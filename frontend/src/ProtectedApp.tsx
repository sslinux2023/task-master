import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import axios from 'axios';
import './ProtectedApp.css';

// Task interface
interface Task {
  _id: string;
  title: string;
  description: string;
  status: 'todo' | 'in-progress' | 'completed';
  priority: 'low' | 'medium' | 'high';
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
  user?: {
    name: string;
    email: string;
  };
}

// Utility functions for task management
const deduplicateTasks = (tasks: Task[]): Task[] => {
  return tasks.filter((task, index, array) => 
    array.findIndex(t => t._id === task._id) === index
  );
};

const generateTaskKey = (task: Task, status: string): string => {
  const timestamp = task.updatedAt || task.createdAt || Date.now().toString();
  return `${status}-${task._id}-${timestamp}`;
};

const ProtectedApp: React.FC = () => {
  const { user, logout } = useAuth();
  const { socket, isConnected } = useSocket();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    status: 'todo' as const,
    priority: 'medium' as const,
    dueDate: ''
  });
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);

  useEffect(() => {
    fetchTasks();
  }, []);

  useEffect(() => {
    if (socket) {
      // Listen for task updates from other users
      socket.on('task-update', (data: { taskId: string; updates: Partial<Task> }) => {
        setTasks(prevTasks => {
          const uniqueTasks = deduplicateTasks(prevTasks);
          return uniqueTasks.map(task => 
            task._id === data.taskId ? { ...task, ...data.updates } : task
          );
        });
      });

      // Listen for new tasks from other users
      socket.on('new-task', (newTask: Task) => {
        setTasks(prevTasks => {
          const uniqueTasks = deduplicateTasks(prevTasks);
          const taskExists = uniqueTasks.some(task => task._id === newTask._id);
          return taskExists ? uniqueTasks : [newTask, ...uniqueTasks];
        });
      });

      // Listen for task deletions from other users
      socket.on('remove-task', (data: { taskId: string }) => {
        setTasks(prevTasks => {
          const uniqueTasks = deduplicateTasks(prevTasks);
          return uniqueTasks.filter(task => task._id !== data.taskId);
        });
      });

      // Listen for online users updates
      socket.on('users-online', (users: string[]) => {
        setOnlineUsers(users);
      });

      // Clean up event listeners
      return () => {
        socket.off('task-update');
        socket.off('new-task');
        socket.off('remove-task');
        socket.off('users-online');
      };
    }
  }, [socket]);

  const fetchTasks = async () => {
    try {
      const response = await axios.get('http://localhost:5000/api/tasks');
      const tasksData = response.data;
      
      // Remove duplicates by task ID
      const uniqueTasks = deduplicateTasks(tasksData);
      
      setTasks(uniqueTasks);
    } catch (error) {
      console.error('Error fetching tasks:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await axios.post('http://localhost:5000/api/tasks', newTask);
      const createdTask = response.data;
      
      setTasks(prevTasks => {
        const uniqueTasks = deduplicateTasks(prevTasks);
        return [createdTask, ...uniqueTasks];
      });
      
      setNewTask({
        title: '',
        description: '',
        status: 'todo',
        priority: 'medium',
        dueDate: ''
      });
      setShowAddTask(false);
      
      // Emit task creation event to other users
      if (socket) {
        socket.emit('task-created', createdTask);
      }
    } catch (error) {
      console.error('Error adding task:', error);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      // Optimistic update - remove from UI immediately
      setTasks(prevTasks => {
        const uniqueTasks = deduplicateTasks(prevTasks);
        return uniqueTasks.filter(task => task._id !== taskId);
      });
      
      await axios.delete(`http://localhost:5000/api/tasks/${taskId}`);
      
      // Emit task deletion event to other users
      if (socket) {
        socket.emit('task-deleted', { taskId });
      }
    } catch (error) {
      console.error('Error deleting task:', error);
      // If there's an error, refetch tasks to restore the correct state
      fetchTasks();
    }
  };

  const handleUpdateTaskStatus = async (taskId: string, newStatus: Task['status']) => {
    try {
      const response = await axios.put(`http://localhost:5000/api/tasks/${taskId}`, {
        status: newStatus
      });
      
      const updatedTask = response.data;
      setTasks(prevTasks => {
        const uniqueTasks = deduplicateTasks(prevTasks);
        return uniqueTasks.map(task => task._id === taskId ? updatedTask : task);
      });
      
      // Emit task update event to other users
      if (socket) {
        socket.emit('task-updated', { 
          taskId, 
          updates: { status: newStatus } 
        });
      }
    } catch (error) {
      console.error('Error updating task:', error);
    }
  };

  const handleUpdateTask = async (taskId: string, updates: Partial<Task>) => {
    try {
      const response = await axios.put(`http://localhost:5000/api/tasks/${taskId}`, updates);
      const updatedTask = response.data;
      setTasks(prevTasks => {
        const uniqueTasks = deduplicateTasks(prevTasks);
        return uniqueTasks.map(task => task._id === taskId ? updatedTask : task);
      });
      
      // Emit task update event to other users
      if (socket) {
        socket.emit('task-updated', { taskId, updates });
      }
    } catch (error) {
      console.error('Error updating task:', error);
    }
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Loading your tasks...</p>
      </div>
    );
  }

  return (
    <div className="protected-app">
      <header className="app-header">
        <div className="header-content">
          <h1>TaskMaster</h1>
          <div className="user-menu">
            <div className="online-indicator">
              <span className={`connection-status ${isConnected ? 'connected' : 'disconnected'}`}>
                ●
              </span>
              {isConnected ? 'Online' : 'Offline'}
              {onlineUsers.length > 0 && (
                <span className="online-users">
                  {onlineUsers.length} user{onlineUsers.length !== 1 ? 's' : ''} online
                </span>
              )}
            </div>
            <span className="welcome-message">Welcome, {user?.name}!</span>
            <button onClick={logout} className="logout-btn">
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        <div className="tasks-container">
          <div className="tasks-header">
            <h2>Team Tasks</h2>
            <button 
              onClick={() => setShowAddTask(!showAddTask)} 
              className="add-task-btn"
            >
              {showAddTask ? 'Cancel' : '+ Add Task'}
            </button>
          </div>

          {showAddTask && (
            <form onSubmit={handleAddTask} className="add-task-form">
              <h3>Add New Task</h3>
              <div className="form-group">
                <input
                  type="text"
                  placeholder="Task title"
                  value={newTask.title}
                  onChange={(e) => setNewTask({...newTask, title: e.target.value})}
                  required
                />
              </div>
              <div className="form-group">
                <textarea
                  placeholder="Task description"
                  value={newTask.description}
                  onChange={(e) => setNewTask({...newTask, description: e.target.value})}
                  rows={3}
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Priority:</label>
                  <select
                    value={newTask.priority}
                    onChange={(e) => setNewTask({...newTask, priority: e.target.value as any})}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Due Date:</label>
                  <input
                    type="date"
                    value={newTask.dueDate}
                    onChange={(e) => setNewTask({...newTask, dueDate: e.target.value})}
                  />
                </div>
              </div>
              <button type="submit" className="submit-task-btn">
                Add Task
              </button>
            </form>
          )}

          <div className="tasks-grid">
            <div className="task-column">
              <h3 className="column-title todo">To Do ({tasks.filter(task => task.status === 'todo').length})</h3>
              {tasks
                .filter(task => task.status === 'todo')
                .map(task => (
                  <TaskCard 
                    key={generateTaskKey(task, 'todo')}
                    task={task} 
                    onDelete={handleDeleteTask}
                    onStatusChange={handleUpdateTaskStatus}
                    onUpdate={handleUpdateTask}
                  />
                ))}
            </div>

            <div className="task-column">
              <h3 className="column-title in-progress">In Progress ({tasks.filter(task => task.status === 'in-progress').length})</h3>
              {tasks
                .filter(task => task.status === 'in-progress')
                .map(task => (
                  <TaskCard 
                    key={generateTaskKey(task, 'in-progress')}
                    task={task} 
                    onDelete={handleDeleteTask}
                    onStatusChange={handleUpdateTaskStatus}
                    onUpdate={handleUpdateTask}
                  />
                ))}
            </div>

            <div className="task-column">
              <h3 className="column-title completed">Completed ({tasks.filter(task => task.status === 'completed').length})</h3>
              {tasks
                .filter(task => task.status === 'completed')
                .map(task => (
                  <TaskCard 
                    key={generateTaskKey(task, 'completed')}
                    task={task} 
                    onDelete={handleDeleteTask}
                    onStatusChange={handleUpdateTaskStatus}
                    onUpdate={handleUpdateTask}
                  />
                ))}
            </div>
          </div>
        </div>
      </main>

      {isConnected && (
        <div className="realtime-indicator">
          <div className="realtime-dot"></div>
          <span>Real-time collaboration active</span>
        </div>
      )}
    </div>
  );
};

// Enhanced TaskCard Component
// Enhanced TaskCard Component with simple status change buttons
const TaskCard: React.FC<{
  task: Task;
  onDelete: (taskId: string) => void;
  onStatusChange: (taskId: string, newStatus: Task['status']) => void;
  onUpdate: (taskId: string, updates: Partial<Task>) => void;
}> = ({ task, onDelete, onStatusChange, onUpdate }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editDescription, setEditDescription] = useState(task.description || '');
  const [editDueDate, setEditDueDate] = useState(task.dueDate || '');
  const [editPriority, setEditPriority] = useState(task.priority);

  const handleSave = () => {
    onUpdate(task._id, {
      title: editTitle,
      description: editDescription,
      dueDate: editDueDate,
      priority: editPriority
    });
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditTitle(task.title);
    setEditDescription(task.description || '');
    setEditDueDate(task.dueDate || '');
    setEditPriority(task.priority);
    setIsEditing(false);
  };

  // Function to get the next status
  const getNextStatus = (currentStatus: Task['status']): Task['status'] | null => {
    switch (currentStatus) {
      case 'todo':
        return 'in-progress';
      case 'in-progress':
        return 'completed';
      case 'completed':
        return null; // No next status for completed tasks
      default:
        return null;
    }
  };

  // Function to get the previous status
  const getPreviousStatus = (currentStatus: Task['status']): Task['status'] | null => {
    switch (currentStatus) {
      case 'completed':
        return 'in-progress';
      case 'in-progress':
        return 'todo';
      case 'todo':
        return null; // No previous status for todo tasks
      default:
        return null;
    }
  };

  // Function to get button text for next status
  const getNextStatusText = (currentStatus: Task['status']): string => {
    switch (currentStatus) {
      case 'todo':
        return 'Start Work';
      case 'in-progress':
        return 'Complete';
      default:
        return '';
    }
  };

  // Function to get button text for previous status
  const getPreviousStatusText = (currentStatus: Task['status']): string => {
    switch (currentStatus) {
      case 'completed':
        return 'Reopen';
      case 'in-progress':
        return 'Move Back';
      default:
        return '';
    }
  };

  return (
    <div className={`task-card priority-${task.priority}`}>
      <div className="task-header">
        {isEditing ? (
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="edit-input"
            placeholder="Task title"
          />
        ) : (
          <h4>{task.title}</h4>
        )}
        <div className="task-actions">
          {isEditing ? (
            <>
              <button onClick={handleSave} className="icon-btn" title="Save">💾</button>
              <button onClick={handleCancel} className="icon-btn" title="Cancel">❌</button>
            </>
          ) : (
            <>
              <button onClick={() => setIsEditing(true)} className="icon-btn" title="Edit">✏️</button>
              <button onClick={() => onDelete(task._id)} className="icon-btn" title="Delete">🗑️</button>
            </>
          )}
        </div>
      </div>
      
      {isEditing ? (
        <>
          <textarea
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            className="edit-textarea"
            placeholder="Task description"
            rows={3}
          />
          <div className="form-group">
            <label>Due Date:</label>
            <input
              type="date"
              value={editDueDate}
              onChange={(e) => setEditDueDate(e.target.value)}
              className="edit-input"
            />
          </div>
          <div className="form-group">
            <label>Priority:</label>
            <select
              value={editPriority}
              onChange={(e) => setEditPriority(e.target.value as any)}
              className="edit-input"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </>
      ) : (
        <>
          <p className="task-description">{task.description || 'No description provided'}</p>
          
          {task.dueDate && (
            <div className="task-due-date">
              📅 Due: {new Date(task.dueDate).toLocaleDateString()}
            </div>
          )}
          
          {task.user && (
            <div className="task-creator">
              👤 Created by: {task.user.name}
            </div>
          )}
        </>
      )}
      
      <div className="task-footer">
        <div className="status-buttons">
          {getPreviousStatus(task.status) && (
            <button
              onClick={() => onStatusChange(task._id, getPreviousStatus(task.status)!)}
              className="status-btn previous-btn"
              title={`Move to ${getPreviousStatus(task.status)}`}
            >
              ← {getPreviousStatusText(task.status)}
            </button>
          )}
          
          {getNextStatus(task.status) && (
            <button
              onClick={() => onStatusChange(task._id, getNextStatus(task.status)!)}
              className="status-btn next-btn"
              title={`Move to ${getNextStatus(task.status)}`}
            >
              {getNextStatusText(task.status)} →
            </button>
          )}
        </div>
        
        <span className={`priority-badge priority-${task.priority}`}>
          {task.priority}
        </span>
      </div>
    </div>
  );
};

export default ProtectedApp;