// Stores expired user authentication tokens
const { DataTypes } = require('sequelize');

module.exports = (db) => {
    return db.define('RevokedToken', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        token: {
            type: DataTypes.TEXT,
            allowNull: false,
            unique: true
        },
        expiresAt: {
            type: DataTypes.DATE,
            allowNull: false
        }
    });
};