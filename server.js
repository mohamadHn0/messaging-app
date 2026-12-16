require('dotenv').config();
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');

const app = express();
const prisma = new PrismaClient();
const port = process.env.PORT || 3000;
app.use(cors());
app.use(express.json());

function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ message: 'No token provided' });
  }
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(401).json({ message: 'Invalid token' });
    }
    req.user = user;
    next();
  }); 
}

app.post('/register', async (req, res) => {
  try {
    const hashedPassword = await bcrypt.hash(req.body.password, 10);
    const newUser = await prisma.user.create({
      data: {
        username: req.body.username,
        password: hashedPassword,
        displayName: req.body.username
      }
    });
    res.status(201).json({ message: 'User created successfully', id: newUser.id });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: 'Username already exists' });
  }
});

app.post('/login', async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { username: req.body.username }
    });
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    const isPasswordMatch = await bcrypt.compare(req.body.password, user.password);
    if (!isPasswordMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    const token = jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET, { expiresIn: '12h' });
    res.json({ token,
  user: { id: user.id, username: user.username, displayName: user.displayName, bio: user.bio, avatarUrl: user.avatarUrl }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

app.get('/users', verifyToken, async (req, res) => {
  try {
    const user = await prisma.user.findMany({
      where: { id: {not:  req.user.id} },
      select: { id: true, username: true, displayName: true, bio: true, avatarUrl: true }
    });
    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }    })

app.put('/profile', verifyToken, async (req, res) => {
  try {
    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        displayName: req.body.displayName, bio: req.body.bio, avatarUrl: req.body.avatarUrl
      },
      select: { id: true, username: true, displayName: true, bio: true, avatarUrl: true }
    });
    res.json(updatedUser);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  } })
  
app.get('/messages/:otherUserId', verifyToken, async (req, res) => {
  const myId = req.user.id;
  const otherUserId = parseInt(req.params.otherUserId, 10);
  try {
    const messages = await prisma.message.findMany({  
      where: {
        OR: [
          { senderId: myId, receiverId: otherUserId },
          { senderId: otherUserId, receiverId: myId }
        ]
      }
    });
    res.json(messages);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

app.post('/messages', verifyToken, async (req, res) => {
  try { 
    const newMessage = await prisma.message.create({
      data: {
        senderId: req.user.id,
        receiverId: Number(req.body.receiverId),
        text: req.body.text
      }
    });
    res.status(201).json(newMessage);
  } 
catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  } }
);

app.delete('/messages/:messageId', verifyToken, async (req, res) => {
  try {
    const messageId = parseInt(req.params.messageId, 10);
    const message = await prisma.message.findUnique({
      where: { id: messageId }
    });
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }
    if (message.senderId !== req.user.id) {
      return res.status(403).json({ message: 'You can only delete your own messages' });
    }
    await prisma.message.delete({
      where: { id: messageId }
    });
    res.json({ message: 'Message deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
});
 
app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});