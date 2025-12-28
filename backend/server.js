// backend/server.js
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
const authRoutes = require('./routes/auth');
const taskRoutes = require('./routes/tasks');
const auth = require('./middleware/auth');
const Task = require('./models/Task');
const User = require('./models/User');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Middleware
app.use(cors({
  origin: 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);

// MongoDB connection
mongoose.connect('mongodb://localhost:27017/taskmaster', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log('MongoDB connected successfully'))
.catch(err => console.error('MongoDB connection error:', err));

// Keep track of online users
const onlineUsers = new Map();

// Socket.IO middleware for authentication
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('No token provided'));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
    const user = await User.findById(decoded.userId).select('-password');
    
    if (!user) {
      return next(new Error('User not found'));
    }

    socket.userId = user._id.toString();
    socket.userName = user.name;
    socket.userEmail = user.email;
    
    next();
  } catch (error) {
    console.error('Socket authentication error:', error);
    next(new Error('Authentication failed'));
  }
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`User connected: ${socket.userName} (${socket.id})`);
  
  // Add user to online users list
  onlineUsers.set(socket.userId, {
    socketId: socket.id,
    name: socket.userName,
    email: socket.userEmail,
    connectedAt: new Date()
  });
  
  // Broadcast updated online users list
  const onlineUsersList = Array.from(onlineUsers.values()).map(user => user.name);
  io.emit('users-online', onlineUsersList);
  
  console.log(`Online users: ${onlineUsersList.join(', ')}`);

  // Join a room for a specific task
  socket.on('join-task', (taskId) => {
    socket.join(taskId);
    console.log(`User ${socket.userName} joined task ${taskId}`);
  });

  // Leave a task room
  socket.on('leave-task', (taskId) => {
    socket.leave(taskId);
    console.log(`User ${socket.userName} left task ${taskId}`);
  });

  // Handle task updates in real-time
  socket.on('task-updated', async (data) => {
    try {
      // Verify user has access to this task
      const task = await Task.findOne({ _id: data.taskId });
      if (task) {
        // Broadcast update to all users except the sender
        socket.broadcast.emit('task-update', data);
        console.log(`Task ${data.taskId} updated by ${socket.userName}`);
      }
    } catch (error) {
      console.error('Error verifying task access:', error);
    }
  });

  // Handle task creation in real-time
  socket.on('task-created', (data) => {
    // Add user information to the task data
    const taskWithUser = {
      ...data,
      user: {
        name: socket.userName,
        email: socket.userEmail
      }
    };
    
    // Broadcast new task to all connected users except sender
    socket.broadcast.emit('new-task', taskWithUser);
    console.log(`New task created by ${socket.userName}: ${data.title}`);
  });

  // Handle task deletion in real-time
  socket.on('task-deleted', (data) => {
    // Broadcast task deletion to all connected users except sender
    socket.broadcast.emit('remove-task', data);
    console.log(`Task ${data.taskId} deleted by ${socket.userName}`);
  });

  // Handle user disconnection
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.userName} (${socket.id})`);
    
    // Remove user from online users list
    onlineUsers.delete(socket.userId);
    
    // Broadcast updated online users list
    const onlineUsersList = Array.from(onlineUsers.values()).map(user => user.name);
    io.emit('users-online', onlineUsersList);
    
    console.log(`Remaining online users: ${onlineUsersList.join(', ') || 'None'}`);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`WebSocket server active on port ${PORT}`);
  console.log('Real-time collaboration features enabled');
});