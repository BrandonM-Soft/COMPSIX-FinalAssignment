const bcrypt = require('bcryptjs');
const { db, User, Task, Collection } = require('./setup');

async function seedDatabase() {
    try {
        // Force sync to reset database
        await db.sync({ force: true });
        console.log('Database reset successfully.');

        // Create sample users
        const hashedPassword = await bcrypt.hash('password123', 10);
        
        const users = await User.bulkCreate([
            {
                name: 'Brandon Mitchell',
                email: 'bmitchell@team.org',
                password: hashedPassword,
                role: 'admin'
            },
            {
                name: 'Agent',
                email: 'agent@team.org',
                password: hashedPassword,
                role: 'manager'
            },
            {
                name: 'James Test',
                email: 'Jtest@team.org',
                password: hashedPassword,
                role: 'viewer'
            }
        ]);

        // Create sample tasks
        await Collection.bulkCreate([
            // John's tasks
            {
                gameName: 'The Legend of Zelda: A Link to the Past',
                mediaType: 'Cartridge',
                platform: 'SNES',
                genre: '',
                releaseDate: '',
            }, 
            {
                gameName: 'Grand Theft Auto VI',
                mediaType: 'Digital',
                platform: 'PS5',
                genre: '',
                releaseDate: '',
            },
            {
                gameName: 'Halo: Combat Evolved',
                mediaType: 'DVD',
                platform: 'Xbox',
                genre: 'Shooter',
                releaseDate: '',
            },
        ]);

        console.log('Database seeded successfully!');
        console.log('Sample users created:');
        console.log('- john@example.com / password123');
        console.log('- jane@example.com / password123');
        console.log('- mike@example.com / password123');
        console.log('Total tasks created:', await Task.count());
        
    } catch (error) {
        console.error('Error seeding database:', error);
    } finally {
        await db.close();
    }
}

seedDatabase();