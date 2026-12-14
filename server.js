const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db, User, Collection } = require('./database/setup');
require('dotenv').config();

const app = express();
const PORT = process.env.port || 3000;

// Middleware
app.use(express.json());
app.use(cors());

// JWT Authentication Middleware
function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({error: 'Access denied. No token provided.'});
    }
    
    const token = authHeader.substring(7);
    
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ 
                error: 'Token expired. Please log in again.' 
            });
        } else if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({ 
                error: 'Invalid token. Please log in again.' 
            });
        } else {
            return res.status(401).json({ 
                error: 'Token verification failed.' 
            });
        }
    }
}

// Role-based middleware functions
function requireManager(req, res, next) {
    // Check if user is authenticated first
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    
    // Check if user has manager or admin role
    if (req.user.role === 'manager' || req.user.role === 'admin') {
        next();
    } else {
        return res.status(403).json({ 
            error: 'Access denied. Manager role required.' 
        });
    }
}

function requireAdmin(req, res, next) {
    // Check if user is authenticated first
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    
    // Check if user has admin role
    if (req.user.role === 'admin') {
        next();
    } else {
        return res.status(403).json({ 
            error: 'Access denied. Admin role required.'
        });
    }
}

// Test database connection
async function testConnection() {
    try {
        await db.authenticate();
        console.log('Connection to database established successfully.');
    } catch (error) {
        console.error('Unable to connect to the database:', error);
    }
}

testConnection();

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        message: 'Task API is running',
        environment: process.env.NODE_ENV,
        timestamp: new Date().toISOString()
    });
});

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        message: 'Welcome to the VG Collection API!',
        endpoints: {
            health: '/health',
            register: 'POST /api/register',
            login: 'POST /api/login',
            passwordReset: 'PUT /api/password',
            collection: 'GET /api/collection (requires auth)',
        }
    });
});

// AUTHENTICATION ROUTES

// POST /api/register - Register new user
app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;
        
        // Validate input
        if (!name || !email || !password) {
            return res.status(400).json({ 
                error: 'Name, email, and password are required' 
            });
        }
        
        // Check if user exists
        const existingUser = await User.findOne({ where: { email } });
        if (existingUser) {
            return res.status(400).json({ 
                error: 'User with this email already exists' 
            });
        }
        
        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);
        
        // Create user
        const newUser = await User.create({
            name,
            email,
            password: hashedPassword
        });
        
        res.status(201).json({
            message: 'User registered successfully',
            user: {
                id: newUser.id,
                name: newUser.name,
                email: newUser.email
            }
        });
        
    } catch (error) {
        console.error('Error registering user:', error);
        res.status(500).json({ error: 'Failed to register user' });
    }
});

// POST /api/login - User login
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        // Validate input
        if (!email || !password) {
            return res.status(400).json({ 
                error: 'Email and password are required' 
            });
        }
        
        // Find user
        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(401).json({ 
                error: 'Invalid email or password' 
            });
        }
        
        // Verify password
        const isValidPassword = await bcrypt.compare(password, user.password);
        if (!isValidPassword) {
            return res.status(401).json({ 
                error: 'Invalid email or password' 
            });
        }
        
        // Generate JWT token
        const token = jwt.sign(
            { 
                id: user.id, 
                name: user.name, 
                email: user.email 
            },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN }
        );
        
        res.json({
            message: 'Login successful',
            token: token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            }
        });
        
    } catch (error) {
        console.error('Error logging in user:', error);
        res.status(500).json({ error: 'Failed to login' });
    }
});

// POST /api/password - Update a Users Password
app.put('/api/password', async (req, res) => {
    try {
        const { email, password, newPassword } = req.body;
        
        // Validate input
        if (!email) {
            return res.status(400).json({ error: 'Email Address Required' });
        } else if (!password) {
            return res.status(400).json({ error: 'Current Password Required'});
        } else if (!newPassword) {
            return res.status(400).json({ error: 'New Password Required'})
        }
        
        // Find user
        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(401).json({ 
                error: 'Invalid email or password' 
            });
        }
        
        // Verify password
        const isValidPassword = await bcrypt.compare(password, user.password);
        if (!isValidPassword) {
            return res.status(401).json({ 
                error: 'Invalid email or password' 
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        
        // Update user password
        await User.update({
            password: hashedPassword
        });
        
        res.status(201).json({
            message: 'Password successfully updated.'
        });
        
    } catch (error) {
        console.error('Error registering user:', error);
        res.status(500).json({ error: 'Failed to register user' });
    }
});

// Collection Routes

// GET /api/collection/ - Get all games from collection
app.get('/api/collection', requireAuth, async (req, res) => {
    try {
        const games = await Collection.findAll({
            order: [['createdAt']]
        });
        
        res.json({
            message: 'Collection retrieved successfully',
            games: games,
            totalGames: games.length
        });
        
    } catch (error) {
        console.error('Error fetching games from collection:', error);
        res.status(500).json({ error: 'Failed to fetch games from collection' });
    }
});

// GET /api/collection/:id - Get single game
app.get('/api/collection/:id', requireAuth, async (req, res) => {
    try {
        const game = await Collection.findOne();
        
        if (!game) {
            return res.status(404).json({ error: 'Game not found in collection' });
        }
        
        res.json(game);
        
    } catch (error) {
        console.error('Error fetching game in collection:', error);
        res.status(500).json({ error: 'Failed to fetch game in collection' });
    }
});

// POST /api/collection - Add new game to collection (Manager Only)
app.post('/api/collection', requireAuth, requireManager, async (req, res) => {
    try {
        const { gameName, mediaType, platform, genre } = req.body;
        
        // Validate input
        if (!gameName) {
            return res.status(400).json({error: 'Title is required'});
        }
        
        // Create game
        const newGame = await Collection.create({
            gameName,
            mediaType,
            platform,
            genre
        });
        
        res.status(201).json({
            message: 'Game added successfully to collection',
            newGame
        });
        
    } catch (error) {
        console.error('Error creating game entry:', error);
        res.status(500).json({ error: 'Failed to create game entry' });
    }
});

// PUT /api/collection/:id - Update game in collection (Admin Only)
app.put('/api/collection/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { gameName, mediaType, platform, genre } = req.body;
        
        // Find task
        const game = await Collection.findOne({});
        
        if (!game) {return res.status(404).json({ error: 'Task not found' });}
        
        // Update task
        await game.update({
            gameName: gameName || game.gameName,
            mediaType: mediaType || game.mediaType,
            platform: platform || game.platform,
            genre: genre || game.genre
        });
        
        res.json({
            message: 'Game entry in collection updated successfully',
            game: game
        });
        
    } catch (error) {
        console.error('Error updating game entry:', error);
        res.status(500).json({ error: 'Failed to update game entry' });
    }
});

// DELETE /api/collection/:id - Delete game from collection (Admin Only)
app.delete('/api/collection/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        // Find game in collection
        const game = await Collection.findOne({});
        
        if (!game) {return res.status(404).json({ error: 'Game not found in collection' });}
        
        // Delete task
        await game.destroy();
        
        res.json({message: 'Game entry successfully deleted from collection'});
        
    } catch (error) {
        console.error('Error deleting game entry from collection:', error);
        res.status(500).json({ error: 'Failed to delete game entry from collection' });
    }
});

// USER Routes (Admin Only)

// GET /api/users - Get all users (Admin Only)
app.get('/api/users', requireAuth, requireAdmin, async (req, res) => {
    try {
        const users = await User.findAll({
            attributes: ['id', 'name', 'email'] // Don't return passwords
        });
        
        res.json(users);
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
});

// PUT /api/users/password/:id - Update a user's password without entering current pasword (Admin Only)
app.put('/api/users/password/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { newPassword } = req.body;
        const user = await User.findOne({});
        if (!user) {return res.status(404).json({ error: 'User not found' });}

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        
        // Update user password
        await User.update({password: hashedPassword});
        
        res.status(201).json({message: 'User password successfully updated.'});
    } catch (error) {
        console.error('Error updating user password:', error);
        res.status(500).json({ error: 'Failed to update user password' });
    }
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ 
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ 
        error: 'Endpoint not found',
        message: `${req.method} ${req.path} is not a valid endpoint`
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV}`);
    console.log(`Health check: http://localhost:${PORT}/health`);
});