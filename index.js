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
app.use(express.json());
app.use(cors({
  origin: 'http://127.0.0.1:5500',
  credentials: true
}));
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

module.exports = {
  app,
};
