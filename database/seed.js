const bcrypt = require('bcryptjs');
const { db, User, Collection } = require('./setup');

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
                email: 'jtest@team.org',
                password: hashedPassword,
                role: 'viewer'
            }
        ]);

        // Create sample collection
        await Collection.bulkCreate([
            {
                gameName: 'The Legend of Zelda: A Link to the Past',
                mediaType: 'Cartridge',
                platform: 'SNES',
                genre: 'Action-adventure',
                releaseYear: 1992
            }, 
            {
                gameName: 'Grand Theft Auto VI',
                mediaType: 'Digital',
                platform: 'PS5',
                genre: 'Action-adventure',
                releaseYear: 2026
            },
            {
                gameName: 'Halo: Combat Evolved',
                mediaType: 'DVD',
                platform: 'Xbox',
                genre: 'First-person shooter',
                releaseYear: 2001
            },
            {
                gameName: 'Super Mario 64',
                mediaType: 'Cartridge',
                platform: 'N64',
                genre: 'Platform',
                releaseYear: 1996
            },
            {
                gameName: 'Gran Turismo 5',
                mediaType: 'Blu-Ray',
                platform: 'PS3',
                genre: 'Racing simulation',
                releaseYear: 2010
            },
            {
                gameName: 'Tetris',
                mediaType: 'Cartridge',
                platform: 'NES',
                genre: 'Puzzle',
                releaseYear: 1989
            },
            {
                gameName: 'Mortal Kombat II',
                mediaType: 'Cartridge',
                platform: 'Genesis',
                genre: 'Fighting',
                releaseYear: 1994
            },
            {
                gameName: 'Titanfall 2',
                mediaType: 'Blu-Ray',
                platform: 'XboxOne',
                genre: 'First-person shooter',
                releaseYear: 2016
            },
            {
                gameName: 'Final Fantasy X',
                mediaType: 'DVD',
                platform: 'PS2',
                genre: 'Role-playing',
                releaseYear: 2001
            }
        ]);

        console.log('Database seeded successfully!');
        console.log('Users Created:');
        console.log('- bmitchell@team.org / password123');
        console.log('- agent@team.org / password123');
        console.log('- jtest@team.org / password123');
        console.log('Total game entries added:', await Collection.count());
        
    } catch (error) {
        console.error('Error seeding database:', error);
    } finally {
        await db.close();
    }
}

seedDatabase();