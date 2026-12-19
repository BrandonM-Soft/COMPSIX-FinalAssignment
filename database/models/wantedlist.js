const { DataTypes } = require('sequelize');

module.exports = (db) => {
    return db.define('Wanted', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        gameName: {
            type: DataTypes.STRING,
            allowNull: false
        },
        mediaType: {
            type: DataTypes.STRING,
            allowNull: false
        },
        platform: {
            type: DataTypes.STRING,
            allowNull: true
        },
        genre: {
            type: DataTypes.STRING,
            allowNull: true
        },
        releaseYear: {
            type: DataTypes.INTEGER,
            allowNull: true
        },
        averagePrice: {
            type: DataTypes.FLOAT,
            allowNull: false
        }
    });
};