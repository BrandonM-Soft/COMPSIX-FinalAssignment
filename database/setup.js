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

// Initialize database function
async function initializeDatabase() {
    await db.authenticate();
    console.log('Database connection established successfully.');
        
    await db.sync({ force: false });
    console.log('Database synchronized successfully.');
}

// Only run the above function when ran directly via `npm run setup`
if (require.main === module) {
    initializeDatabase()
        .catch((error) => {
            console.error('Unable to connect to database:', error);
            process.exitCode = 1;
        })
        .finally(async () => {
            await db.close(); // Cleanly close the database when finished.
        })
}
initializeDatabase();

module.exports = {
    db,
    User,
    Collection,
    WantedList,
    SavedList,
    initializeDatabase
};