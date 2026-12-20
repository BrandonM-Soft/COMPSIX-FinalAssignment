const bcrypt = require('bcryptjs');
const { db, User, Collection, WantedList, SavedList } = require('./setup');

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
                platform: 'Xbox One',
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

        const gamesWanted = await WantedList.bulkCreate ([
            {
                gameName: 'Metroid Prime',
                mediaType: 'MiniDVD',
                platform: 'GameCube',
                genre: 'Action-adventure',
                releaseYear: 2002,
                averagePrice: 19.99
            },
            {
                gameName: 'Final Fantasy VII',
                mediaType: 'CD',
                platform: 'PS1',
                genre: 'Role-playing',
                releaseYear: 1997,
                averagePrice: 25.82
            },
            {
                gameName: 'Half-Life',
                mediaType: 'CD',
                platform: 'PC (Windows)',
                genre: 'First-person shooter',
                releaseYear: 1998,
                averagePrice: 15.00
            },
            {
                gameName: 'Wii Sports',
                mediaType: 'DVD',
                platform: 'Wii',
                genre: 'Sports',
                releaseYear: 2001,
                averagePrice: 27.00
            },
            {
                gameName: 'Star Wars: Battlefront II',
                mediaType: 'DVD',
                platform: 'PS2',
                genre: 'Shooter',
                releaseYear: 2005,
                averagePrice: 8.82
            },
            {
                gameName: 'Street Fighter II Turbo: Hyper Fighting',
                mediaType: 'Cartridge',
                platform: 'SNES',
                genre: 'Fighting',
                releaseYear: 1992,
                averagePrice: 22.28
            },
            {
                gameName: 'Pokémon Emerald',
                mediaType: 'Cartridge',
                platform: 'GBA',
                genre: 'Role-Playing',
                releaseYear: 2004,
                averagePrice: 204.68
            }
        ]);

        await SavedList.bulkCreate([
            {
                gameName: 'Pokémon Emerald',
                mediaType: 'Cartridge',
                platform: 'GBA',
                genre: 'Role-Playing',
                releaseYear: 2004,
                price: 199.99,
                vendor: 'Ebay',
                link: 'https://www.ebay.com/itm/406881656439',
                assignedUserId: users[1].id, // Agent submitted this entry
                wantedId: gamesWanted[6].id // Link to entry of the same name
            },
            {
                gameName: 'Wii Sports',
                mediaType: 'DVD',
                platform: 'Wii',
                genre: 'Sports',
                releaseYear: 2001,
                price: 29.99,
                vendor: 'GameStop',
                link: 'https://www.gamestop.com/video-games/wii/products/wii-sports---nintendo-wii/917061.html',
                assignedUserId: users[2].id, // James Test submitted this entry
                wantedId: gamesWanted[3].id // Link to entry of the same name
            },
            // This "made-up" entry is a test for the following:
            // - The price is $0.00 or free
            // - An entry in SavedList isn't linked to an entry in WantedList
            // - The link is null
            {
                gameName: 'DOOM',
                mediaType: 'FloppyDisk',
                platform: 'PC (MS-DOS)',
                genre: 'First-person shooter',
                releaseYear: 1993,
                price: 0.00,
                vendor: 'Peter Stein @ Portland Retro Gaming Expo',
                assignedUserId: users[0].id // Brandon Mitchell submitted this entry
            }
        ]);

        console.log('Database seeded successfully!');
        console.log('Users Created:');
        console.log('- bmitchell@team.org / password123');
        console.log('- agent@team.org / password123');
        console.log('- jtest@team.org / password123');
        console.log('Total entries added to Collection:', await Collection.count());
        console.log('Total entries added to WantedList:', await WantedList.count());
        console.log('Total entries added to SavedList:', await SavedList.count());
        
    } catch (error) {
        console.error('Error seeding database:', error);
    } finally {
        await db.close();
    }
}

seedDatabase();