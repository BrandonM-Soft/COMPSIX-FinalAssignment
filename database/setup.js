const { Sequelize } = require('sequelize');
require('dotenv').config();

// Initialize database connection
const db = new Sequelize({
    dialect: 'sqlite',
    storage: path.join(__dirname, process.env.DB_NAME || 'collection.db'),
    logging: false
});

// Load models
const User = require('./models/user')(db);
const Collection = require('./models/collection')(db);
const WantedList = require('./models/wantedlist')(db);
const SavedList = require('./models/savedlist')(db);

// Define Relationships
User.hasMany(SavedList, { foreignKey: 'assignedUserId', as: 'submittedListings' });
SavedList.belongsTo(User, { foreignKey: 'assignedUserId', as: 'userId' });

// Initialize database
async function initializeDatabase() {
    try {
        await db.authenticate();
        console.log('Database connection established successfully.');
        
        await db.sync({ force: false });
        console.log('Database synchronized successfully.');
        
    } catch (error) {
        console.error('Unable to connect to database:', error);
    }
}

initializeDatabase();

module.exports = {
    db,
    User,
    Collection,
    WantedList,
    SavedList
};