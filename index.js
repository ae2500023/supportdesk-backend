const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const authRouter = require('./routes/authRoutes');
const profileRouter = require('./routes/profileRoutes');
const categoryRouter = require('./routes/categoryRoutes');
const ticketRouter = require('./routes/ticketRoutes');
const notificationRouter = require('./routes/notificationRoutes');
const adminRouter = require('./routes/adminRoutes');
const userRouter = require('./routes/userRoutes');
const logRouter = require('./routes/logRoutes');

// Create an instance of the Express application
const app = express();

// No global rate limiter here: the pages poll the API every few seconds,
// so limits go on the login routes only, later
// cors comes before express.json so error answers also carry the CORS headers
app.use(cors({
  origin: 'http://127.0.0.1:5500',
  credentials: true
}));
app.use(express.json());
app.use(cookieParser());

app.get('/', (req, res) => {
  res.json({ message: 'SupportDesk API is running' });
});

app.use('/auth', authRouter);
app.use('/profile', profileRouter);
app.use('/categories', categoryRouter);
app.use('/tickets', ticketRouter);
app.use('/notifications', notificationRouter);
app.use('/dashboard', adminRouter);
app.use('/users', userRouter);
app.use('/logs', logRouter);

// Any address that no router matched
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Express jumps here when the JSON body cannot be read, is too large, or a route throws.
// We answer in our usual JSON shape and never send the stack trace.
// next is not used, but Express only sees an error handler when it has four arguments.
app.use((error, req, res, next) => {
  if (error.status === 413) {
    return res.status(413).json({ message: 'Request body is too large' });
  }
  if (error.status === 400) {
    return res.status(400).json({ message: 'Request body is not valid JSON' });
  }
  console.error(error);
  res.status(500).json({ message: 'Server error' });
});

module.exports = {
  app,
};
