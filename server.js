const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const crypto = require('crypto')
const jwt = require('jsonwebtoken');
const { User, Collection, WantedList, SavedList, RevokedToken, initializeDatabase } = require('./database/setup');
const { Op } = require('sequelize');
const wantedlist = require('./database/models/wantedlist');
const savedlist = require('./database/models/savedlist');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(cors());

// JWT Authentication Middleware
async function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({error: 'Access denied. No token provided.'});
    }
    
    const token = authHeader.substring(7);
    let decoded;
    
    // Verify Signature
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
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

    // Check if token is revoked
    try {
        const revoked = await RevokedToken.findOne({ where: { token } });
        if (revoked) { return res.status(401).json({ error: 'Token has been revoked. Please log in again.' });}
        req.user = decoded;
        req.token = token; // Save token until logout
        next();
    } catch (error) {
        console.error('Error checking token revocation:', error);
        return res.status(500).json({ error: 'Authentication check failed.' });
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

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        message: 'VG Collection API is running',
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
            register: '/api/register',
            login: '/api/login',
            profile: '/api/profile',
            passwordReset: '/api/password (requires auth)',
            collection: '/api/collection (requires auth)',
            wantedlist: '/api/wanted (requires auth)',
            savedlist: '/api/saved (requires auth)',
            users: '/api/users (admin only)'
        }
    });
});

// AUTHENTICATION ROUTES

// POST /api/register - Register new user
app.post('/api/register', async (req, res) => {
    try {
        // Return 400 bad request if no body was contained in request
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
        
        // Parse body
        const { name, email, password } = req.body;
        
        // Check if all fields are included as non-null string
        if (typeof name !== 'string' || name.trim() === '') {
            return res.status(400).json({ error: 'Please include a valid name' });
        } else if (typeof email !== 'string' || email.trim() === '') {
            return res.status(400).json({ error: 'Please include a valid email address' });
        } else if (typeof password !== 'string' || password.trim() === '') {
            return res.status(400).json({ error: 'Password can not be blank' });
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
        // Return 400 bad request if no body was contained in request
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
        
        // Parse body
        const { email, password } = req.body;
        
        // Validate input
        if (typeof email !== 'string' || email.trim() === '') {
            return res.status(400).json({ error: 'Please include a valid email address' });
        } else if (typeof password !== 'string' || password.trim() === '') {
            return res.status(400).json({ error: 'Please include a valid password' });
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
                email: user.email,
                role: user.role,
                // Added to midigate the risk of 2 of the same tokens 
                // being generated at the same time in automated tests
                jti: crypto.randomUUID() 
            },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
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

// POST /api/logout - Log out user and revoke token
app.post('/api/logout', requireAuth, async (req, res) => {
    try {
        // Convert seconds to milliseconds
        const expiresAt = req.user.exp
            ? new Date(req.user.exp * 1000)
            : new Date(Date.now() + 24 * 60 * 60 * 1000);

        // Save token if not present
        await RevokedToken.findOrCreate({
            where: { token: req.token },
            defaults: { expiresAt }
        });

        // Purge expired tokens
        await RevokedToken.destroy({
            where: {
                expiresAt: { [Op.lt]: new Date() }
            }
        });

        res.status(200).json({ message: 'Logout successful.' });
    } catch (error) {
        console.error('Error logging out user:', error);
        res.status(500).json({ error: 'Failed to log out.' });
    }
});

// PUT /api/password - Update a Users Password
app.put('/api/password', requireAuth, async (req, res) => {
    try {
        // Return 400 bad request if no body was contained in request
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
        
        // Find user
        const user = await User.findByPk(req.user.id);
        
        // Return 404 if user was not found
        if (!user) { return res.status(404).json({ error: 'User not found' }); }
        
        // Parse body
        const { currentPassword, newPassword } = req.body;

        // Validate input
        // Check if all fields are included as non-null strings
        if (typeof currentPassword !== 'string' || currentPassword.trim() === '') {
            return res.status(400).json({ error: 'Current Password can not be blank' });
        } else if (typeof newPassword !== 'string' || newPassword.trim() === '') {
            return res.status(400).json({ error: 'New Password can not be blank' });
        }
        
        // Verify password
        const isValidPassword = await bcrypt.compare(currentPassword, user.password);
        if (!isValidPassword) {
            return res.status(401).json({ 
                error: 'Invalid password' 
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        
        // Update user password
        await user.update({
            password: hashedPassword
        });
        
        res.status(200).json({
            message: 'Password successfully updated.'
        });
        
    } catch (error) {
        console.error('Error updating password:', error);
        res.status(500).json({ error: 'Failed to update password' });
    }
});

// GET /api/profile - Get current user profile
app.get('/api/profile', requireAuth, async (req, res) => {
    try {
        const user = await User.findByPk(req.user.id, {
            attributes: ['id', 'name', 'email', 'role'] // Do not return password
        });
        
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }
        
        res.json(user);
    } catch (error) {
        console.error('Error fetching user profile:', error);
        res.status(500).json({ error: 'Failed to fetch user profile' });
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
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }

        // Find the game by id
        const game = await Collection.findByPk(req.params.id);
        
        // Return 404 if not found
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
        // Return 400 bad request if no body was contained in request
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
        
        // Parse body
        const { gameName, mediaType, platform, genre, releaseYear } = req.body;
        
        // Validate Input
        if (typeof gameName !== 'string' || gameName.trim() === '') { return res.status(400).json({error: 'Game Name is required'}); }
        if (typeof mediaType !== 'string' || mediaType.trim() === '') { return res.status(400).json({error: 'Media Type is required'}); }
        // Validate input for optional fields if included
        if (platform !== undefined && (typeof platform !== 'string' || platform.trim() === '')) { return res.status(400).json({error: 'Platform can only be a non-empty string'}); }
        if (genre !== undefined && (typeof genre !== 'string' || genre.trim() === '')) { return res.status(400).json({error: 'Genre can only be a non-empty string'}); }
        if (releaseYear !== undefined && (typeof releaseYear !== 'number' || releaseYear <= 0)) { return res.status(400).json({error: 'Release Year can only be a non-empty positive integer'}); }
        
        // Create game
        const newGame = await Collection.create({
            gameName,
            mediaType,
            platform,
            genre,
            releaseYear
        });
        
        res.status(201).json({ message: 'Game added successfully to collection', newGame });
        
    } catch (error) {
        console.error('Error creating game entry for collection:', error);
        res.status(500).json({ error: 'Failed to create game entry for collection' });
    }
});

// PUT /api/collection/:id - Update game in collection (Admin Only)
app.put('/api/collection/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        // Return 400 bad request if no body was contained in request
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
        
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }
        
        // Find game
        const game = await Collection.findByPk(req.params.id);

        // Return 404 if no game was found
        if (!game) {return res.status(404).json({ error: 'Game not found in collection' });}
        
        // Parse body
        const { gameName, mediaType, platform, genre, releaseYear } = req.body;
        
        // Validate input for required fields
        if (typeof gameName !== 'string' || gameName.trim() === '') { return res.status(400).json({error: 'Game Name is required'}); }
        if (typeof mediaType !== 'string' || mediaType.trim() === '') { return res.status(400).json({error: 'Media Type is required'}); }
        // Validate input for optional fields if included
        if (platform !== undefined && (typeof platform !== 'string' || platform.trim() === '')) { return res.status(400).json({error: 'Platform can only be a non-empty string'}); }
        if (genre !== undefined && (typeof genre !== 'string' || genre.trim() === '')) { return res.status(400).json({error: 'Genre can only be a non-empty string'}); }
        if (releaseYear !== undefined && (typeof releaseYear !== 'number' || releaseYear <= 0)) { return res.status(400).json({error: 'Release Year can only be a non-empty positive integer'}); }

        // Update game
        await game.update({
            gameName: gameName !== undefined ? gameName: game.gameName,
            mediaType: mediaType !== undefined ? mediaType: game.mediaType,
            platform: platform !== undefined ? platform: game.platform,
            genre: genre !== undefined ? genre: game.genre,
            releaseYear: releaseYear !== undefined ? releaseYear: game.releaseYear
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
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }
    
        // Find game in collection
        const game = await Collection.findByPk(req.params.id);
        
        // Return 404 if no game was found
        if (!game) {return res.status(404).json({ error: 'Game not found in collection' });}
        
        // Delete game
        await game.destroy();
        
        res.json({message: 'Game entry successfully deleted from collection'});
        
    } catch (error) {
        console.error('Error deleting game entry from collection:', error);
        res.status(500).json({ error: 'Failed to delete game entry from collection' });
    }
});

// Wanted List Routes

// GET /api/wanted/ - Get all games from wanted list
app.get('/api/wanted', requireAuth, async (req, res) => {
    try {
        const games = await WantedList.findAll({order: [['createdAt']]});
        
        res.json({
            message: 'Wanted list retrieved successfully',
            games: games,
            totalGames: games.length
        });
        
    } catch (error) {
        console.error('Error fetching games from wanted list:', error);
        res.status(500).json({ error: 'Failed to fetch games from wanted list' });
    }
});

// GET /api/wanted/:id - Get single game from wanted list
app.get('/api/wanted/:id', requireAuth, async (req, res) => {
    try {
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }

        // Find game by id
        const game = await WantedList.findByPk(req.params.id);
        
        // Return 404 if no game was found
        if (!game) {
            return res.status(404).json({ error: 'Game not found in wanted list' });
        }
        
        res.json(game);
        
    } catch (error) {
        console.error('Error fetching game in wanted list:', error);
        res.status(500).json({ error: 'Failed to fetch game in wanted list' });
    }
});

// POST /api/wanted - Add new game to wanted list (Manager Only)
app.post('/api/wanted', requireAuth, requireManager, async (req, res) => {
    try {
        // Return 404 if no body was received
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
        
        // Parse body
        const { gameName, mediaType, platform, genre, releaseYear, averagePrice } = req.body;

        // Validate Input
        if (typeof gameName !== 'string' || gameName.trim() === '') { return res.status(400).json({error: 'Game Name is required'}); }
        if (typeof mediaType !== 'string' || mediaType.trim() === '') { return res.status(400).json({error: 'Media Type is required'}); }
        // Validates averagePrice, ensuring it is a number at 0 or greater
        if (
            averagePrice === undefined || 
            averagePrice === null || 
            typeof averagePrice !== 'number' || 
            Number.isNaN(averagePrice) || 
            averagePrice < 0
        ) {
            return res.status(400).json({error: 'Average Price must be included as a float number at least 0 or greater'});
        }
        // Validate input for optional fields if included
        if (platform !== undefined && (typeof platform !== 'string' || platform.trim() === '')) { return res.status(400).json({error: 'Platform can only be a non-empty string'}); }
        if (genre !== undefined && (typeof genre !== 'string' || genre.trim() === '')) { return res.status(400).json({error: 'Genre can only be a non-empty string'}); }
        if (releaseYear !== undefined && (typeof releaseYear !== 'number' || releaseYear <= 0)) { return res.status(400).json({error: 'Release Year can only be a non-empty positive integer'}); }
        
        // Create game
        const newGame = await WantedList.create({
            gameName,
            mediaType,
            platform,
            genre,
            releaseYear,
            averagePrice
        });
        
        res.status(201).json({ message: 'Game added successfully to wanted list', newGame });
        
    } catch (error) {
        console.error('Error creating game entry for wanted list:', error);
        res.status(500).json({ error: 'Failed to create game entry for wanted list' });
    }
});

// PUT /api/wanted/:id - Update game in wanted list (Manager Only)
app.put('/api/wanted/:id', requireAuth, requireManager, async (req, res) => {
    try {
        // Return 400 bad request if no body was contained in request
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
        
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }
        
        // Find game
        const game = await WantedList.findByPk(req.params.id);
        
        // Return 404 if no game was found
        if (!game) {return res.status(404).json({ error: 'Game not found in wanted list' });}
        
        // Parse body
        const { gameName, mediaType, platform, genre, releaseYear, averagePrice } = req.body;
        
        // Validate input for required fields
        if (typeof gameName !== 'string' || gameName.trim() === '') { return res.status(400).json({error: 'Game Name is required'}); }
        if (typeof mediaType !== 'string' || mediaType.trim() === '') { return res.status(400).json({error: 'Media Type is required'}); }
        // Validates averagePrice, ensuring it is a number at 0 or greater
        if (
            averagePrice === undefined || 
            averagePrice === null || 
            typeof averagePrice !== 'number' || 
            Number.isNaN(averagePrice) || 
            averagePrice < 0
        ) {
            return res.status(400).json({error: 'Average Price must be included as a float number at least 0 or greater'});
        }
        // Validate input for optional fields if included
        if (platform !== undefined && (typeof platform !== 'string' || platform.trim() === '')) { return res.status(400).json({error: 'Platform can only be a non-empty string'}); }
        if (genre !== undefined && (typeof genre !== 'string' || genre.trim() === '')) { return res.status(400).json({error: 'Genre can only be a non-empty string'}); }
        if (releaseYear !== undefined && (typeof releaseYear !== 'number' || releaseYear <= 0)) { return res.status(400).json({error: 'Release Year can only be a non-empty positive integer'}); }
        
        // Update game
        await game.update({
            gameName: gameName !== undefined ? gameName: game.gameName,
            mediaType: mediaType !== undefined ? mediaType: game.mediaType,
            platform: platform !== undefined ? platform: game.platform,
            genre: genre !== undefined ? genre: game.genre,
            releaseYear: releaseYear !== undefined ? releaseYear: game.releaseYear,
            averagePrice: averagePrice !== undefined ? averagePrice: game.averagePrice
        });
        
        res.json({
            message: 'Game entry in wanted list updated successfully',
            game: game
        });
        
    } catch (error) {
        console.error('Error updating game entry in wanted list:', error);
        res.status(500).json({ error: 'Failed to update game entry in wanted list' });
    }
});

// DELETE /api/wanted/:id - Delete game from wanted list (Admin Only)
app.delete('/api/wanted/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }
        
        // Find game in wanted list
        const game = await WantedList.findByPk(req.params.id);
        
        if (!game) {return res.status(404).json({ error: 'Game not found in wanted list' });}
        
        // Delete game
        await game.destroy();
        
        res.json({message: 'Game entry successfully deleted from wanted list'});
        
    } catch (error) {
        console.error('Error deleting game entry from wanted list:', error);
        res.status(500).json({ error: 'Failed to delete game entry from wanted list' });
    }
});

// Saved List Routes

// GET /api/saved/ - Get all entries in SavedList associated with the user OR all entries (Manager Only)
app.get('/api/saved', requireAuth, async (req, res) => {
    try {
        let games
        // If user is manager or above, list all entries
        if (req.user.role === 'manager' || req.user.role === 'admin') {
            games = await SavedList.findAll({
                order: [['createdAt']],
                include: [
                {
                    model: User,
                    as: 'submittedBy',
                    attributes: ['id', 'name', 'email']
                },
                {
                    model: WantedList,
                    as: 'wantedGame',
                    attributes: ['id', 'gameName', 'averagePrice']
                }
            ]
            });
        // Else, only list entries submitted by the current user
        } else {
            games = await SavedList.findAll({
                where: { assignedUserId: req.user.id },
                order: [['createdAt']],
                include: [
                {
                    model: User,
                    as: 'submittedBy',
                    attributes: ['id', 'name', 'email']
                },
                {
                    model: WantedList,
                    as: 'wantedGame',
                    attributes: ['id', 'gameName', 'averagePrice']
                }
            ]
            });
        }
        
        res.json({
            message: 'Saved list retrieved successfully',
            games: games,
            totalGames: games.length
        });
        
    } catch (error) {
        console.error('Error fetching games from saved list:', error);
        res.status(500).json({ error: 'Failed to fetch games from saved list' });
    }
});

// GET /api/saved/:id - Get single game from saved list
app.get('/api/saved/:id', requireAuth, async (req, res) => {
    try {
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }
        
        // Find game in SavedList
        const game = await SavedList.findByPk(req.params.id);
        
    // Return 404 if game is not found
        if (!game) { return res.status(404).json({ error: 'Game not found in saved list' }); }
        
        // If user is not a manager or above, and they did not submit the entry, return 403 forbidden
        if ((req.user.role !== 'manager' && req.user.role !== 'admin') && (game.assignedUserId !== req.user.id)) {
            return res.status(403).json({ error: 'You are not allowed to view this entry' });
        }
        
        res.json(game);
        
    } catch (error) {
        console.error('Error fetching game in saved list:', error);
        res.status(500).json({ error: 'Failed to fetch game in saved list' });
    }
});

// POST /api/saved - Add new game to saved list
app.post('/api/saved', requireAuth, async (req, res) => {
    try {
        // Return 400 bad request if no body was contained in request
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
       
        // Parse body
        const { gameName, mediaType, platform, genre, releaseYear, price, vendor, link, wantedId } = req.body;

        // Validate input for required fields
        if (typeof gameName !== 'string' || gameName.trim() === '') { return res.status(400).json({error: 'Game Name is required'}); }
        if (typeof mediaType !== 'string' || mediaType.trim() === '') { return res.status(400).json({error: 'Media Type is required'}); }
        if (typeof vendor !== 'string' || vendor.trim() === '') { return res.status(400).json({error: 'Vendor is required'}); }
        // Validates price, ensuring it is a number at 0 or greater
        if (
            price === undefined || 
            price === null || 
            typeof price !== 'number' || 
            Number.isNaN(price) || 
            price < 0
        ) {
            return res.status(400).json({error: 'Price must be included as a positive float number'});
        }
        // Validate input for optional fields if included
        if (platform !== undefined && (typeof platform !== 'string' || platform.trim() === '')) { return res.status(400).json({error: 'Platform can only be a non-empty string'}); }
        if (genre !== undefined && (typeof genre !== 'string' || genre.trim() === '')) { return res.status(400).json({error: 'Genre can only be a non-empty string'}); }
        if (releaseYear !== undefined && (typeof releaseYear !== 'number' || releaseYear <= 0)) { return res.status(400).json({error: 'Release Year can only be a non-empty positive integer'}); }
        
        // If wantedId is provided, validate the input and check if an entry exists in WantedList
        if (wantedId && typeof wantedId !== 'number') {
            return res.status(400).json({error: 'Invalid wantedId number'});
        } else if (wantedId) {
            const game = await WantedList.findByPk(wantedId);
            if (!game) {
                return res.status(404).json({ error: 'Game not found with the provided wantedId' });
            }
        }
        
        // Create game
        const newGame = await SavedList.create({
            gameName,
            mediaType,
            platform,
            genre,
            releaseYear,
            price,
            vendor,
            link,
            assignedUserId: req.user.id, // Assign the current user as the submitter of the entry
            wantedId
        });
        
        res.status(201).json({ message: 'Game added successfully to saved list', newGame });
        
    } catch (error) {
        console.error('Error creating game entry for saved list:', error);
        res.status(500).json({ error: 'Failed to create game entry for saved list' });
    }
});

// PUT /api/saved/:id - Update game in saved list (Manager Only)
app.put('/api/saved/:id', requireAuth, requireManager, async (req, res) => {
    try {
        // Return 400 bad request if no body was contained in request
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
        
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }
        
        // Find game
        const game = await SavedList.findByPk(req.params.id);
        
        // Return 404 if game is not found
        if (!game) {return res.status(404).json({ error: 'Game not found in saved list' });}

        // Parse body
        const { gameName, mediaType, platform, genre, releaseYear, price, vendor, link } = req.body;
        
        // Validate input for required fields
        if (typeof gameName !== 'string' || gameName.trim() === '') { return res.status(400).json({error: 'Game Name is required'}); }
        if (typeof mediaType !== 'string' || mediaType.trim() === '') { return res.status(400).json({error: 'Media Type is required'}); }
        if (typeof vendor !== 'string' || vendor.trim() === '') { return res.status(400).json({error: 'Vendor is required'}); }
        // Validates price, ensuring it is a number at 0 or greater
        if (
            price === undefined || 
            price === null || 
            typeof price !== 'number' || 
            Number.isNaN(price) || 
            price < 0
        ) {
            return res.status(400).json({error: 'Price must be included as a positive float number'});
        }
        // Validate input for optional fields if included
        if (platform !== undefined && (typeof platform !== 'string' || platform.trim() === '')) { return res.status(400).json({error: 'Platform can only be a non-empty string'}); }
        if (genre !== undefined && (typeof genre !== 'string' || genre.trim() === '')) { return res.status(400).json({error: 'Genre can only be a non-empty string'}); }
        if (releaseYear !== undefined && (typeof releaseYear !== 'number' || releaseYear <= 0)) { return res.status(400).json({error: 'Release Year can only be a non-empty positive integer'}); }
        
        // Update game
        await game.update({
            gameName: gameName !== undefined ? gameName: game.gameName,
            mediaType: mediaType !== undefined ? mediaType: game.mediaType,
            platform: platform !== undefined ? platform: game.platform,
            genre: genre !== undefined ? genre: game.genre,
            releaseYear: releaseYear !== undefined ? releaseYear: game.releaseYear,
            price: price !== undefined ? price: game.price,
            vendor: vendor !== undefined ? vendor: game.vendor,
            link: link !== undefined ? link: game.link
        });
        
        res.json({
            message: 'Game entry in saved list updated successfully',
            game: game
        });
        
    } catch (error) {
        console.error('Error updating game entry in saved list:', error);
        res.status(500).json({ error: 'Failed to update game entry in saved list' });
    }
});

// DELETE /api/saved/:id - Delete game from saved list (Manager Only)
app.delete('/api/saved/:id', requireAuth, requireManager, async (req, res) => {
    try {
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }

        // Find game in saved list
        const game = await SavedList.findByPk(req.params.id);
        
        if (!game) {return res.status(404).json({ error: 'Game not found in saved list' });}
        
        // Delete game
        await game.destroy();
        
        res.json({message: 'Game entry successfully deleted from saved list'});
        
    } catch (error) {
        console.error('Error deleting game entry from saved list:', error);
        res.status(500).json({ error: 'Failed to delete game entry from saved list' });
    }
});

// Users Routes (Admin Only)

// GET /api/users - Get all users (Admin Only)
app.get('/api/users', requireAuth, requireAdmin, async (req, res) => {
    try {
        const users = await User.findAll({
            attributes: ['id', 'name', 'email', 'role'] // Do not return passwords
        });
        
        res.json(users);
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
});

// GET /api/users/:id - Get a specific user (Admin Only)
app.get('/api/users/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }

        // Find user by id
        const user = await User.findByPk(req.params.id);
        
        // Return 404 if user is not found
        if (!user) { return res.status(404).json({ error: 'User not found' }); }

        // Return all user info except password
        res.json({ 
            id: user.id, 
            name: user.name, 
            email: user.email, 
            role: user.role 
        });

    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
});

// PUT /api/users/:id - Update a user's information (Name, Email, and Role)
app.put('/api/users/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        // Return 400 bad request if no body was contained in request
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
        
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }
        
        // Find user by id
        const user = await User.findByPk(req.params.id);
        
        // Return 404 if user is not found
        if (!user) {return res.status(404).json({ error: 'User not found' });}
        
        // Parse body
        const { name, email, role } = req.body;

        // Check if all fields included in the body are non-null strings
        if (name !== undefined && (typeof name !== 'string' || name.trim() === '')) {
            return res.status(400).json({ error: 'Please enter a valid name' });
        } else if (email !== undefined && (typeof email !== 'string' || email.trim() === '')) {
            return res.status(400).json({ error: 'Please enter a valid email address' });
        } else if (role !== undefined && (typeof role !== 'string' || !['viewer', 'manager', 'admin'].includes(role))) {
            return res.status(400).json({ error: 'Invalid role. Valid roles are "viewer", "manager", and "admin".' });
        }
        
        // Update user information
        await user.update({
            name: name || user.name,
            email: email || user.email,
            role: role || user.role
        });
        
        res.status(200).json({message: 'User info successfully updated.', name, email, role});
        
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ error: 'Request has caused a conflict'});
        }
        console.error('Error updating user info:', error);
        res.status(500).json({ error: 'Failed to update user info' });
    }
});

// PUT /api/users/:id/password - Update a user's password without entering current password (Admin Only)
app.put('/api/users/:id/password', requireAuth, requireAdmin, async (req, res) => {
    try {
        // Return 400 bad request if no body was contained in request
        if (!req.body) {return res.status(400).json({error: 'Request received with no body'});}
        
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }
        
        // Find user by id
        const user = await User.findByPk(req.params.id);
        
        // Return 404 if user is not found
        if (!user) {return res.status(404).json({ error: 'User not found' });}

        // Parse body
        const { newPassword } = req.body;

        // Validate input
        if (typeof newPassword !== 'string' || newPassword.trim() === '') {
            return res.status(400).json({error: 'New Password must be included as a non-empty string'});
        }

        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        
        // Update user password
        await user.update({password: hashedPassword});
        
        res.status(200).json({message: 'User password successfully updated.'});
    } catch (error) {
        console.error('Error updating user password:', error);
        res.status(500).json({ error: 'Failed to update user password' });
    }
});

// DELETE /api/users/:id - Delete a user (Admin Only)
app.delete('/api/users/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        // Return 400 bad request for non-positive integer for id
        if (!(/^\d+$/.test(req.params.id)) || Number(req.params.id) <= 0) { return res.status(400).json({ error: 'Id must be a postitive integer' }); }

        // Find user
        const user = await User.findByPk(req.params.id);
        
        // Return 404 if user is not found
        if (!user) {return res.status(404).json({ error: 'User not found' });}
        
        // Delete user
        await user.destroy();
        
        res.json({message: 'User successfully deleted'});
        
    } catch (error) {
        console.error('Error deleting user:', error);
        res.status(500).json({ error: 'Failed to delete user' });
    }
});


// Error handling middleware

// 404 handler
app.use((req, res) => {
    res.status(404).json({ 
        error: 'Endpoint not found',
        message: `${req.method} ${req.path} is not a valid endpoint`
    });
});

// Global error handlers 400, 409, 500
app.use((err, req, res, next) => {
    // Invalid JSON Syntax
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({
            error: 'Invalid JSON',
            message: 'Incorrect JSON syntax in request body'
        });
    }

    // Sequelize validation error
    if (err.name === 'SequelizeValidationError') {
        return res.status(400).json({
            error: 'Validation error',
            message: err.errors ? err.errors.map(e => e.message).join(', ') : err.message
        });
    }

    // Sequelize unique constraint error
    if (err.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({
            error: 'Conflict error',
            message: 'An entry with that unique value already exists'
        });
    }

    // Unknown error
    console.error('Unhandled error:', err);
    return res.status(500).json({
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
    });
});

// Initialize database & start server
async function startServer() {
    try {
        await initializeDatabase(); // Do not proceed until completed
        app.listen(PORT, () => {
            console.log(`Server now running on http://localhost:${PORT}`);
            console.log(`Environment: ${process.env.NODE_ENV}`);
            console.log(`Health check: http://localhost:${PORT}/health`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

// Main function
if (require.main === module) {
    startServer ();
}

module.exports = app; // Export app for Jest testing