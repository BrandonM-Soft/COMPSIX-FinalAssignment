# COMPSIX-FinalAssignment

Link to Render App [Here](https://compsix-finalassignment.onrender.com)

## Overview

My Final Project is a REST API for a Video Game Collection Database. It allows users to interact with their video game collections stored in an SQLite database through HTML requests. Using this, people who are into video game collecting can keep track of their current collection, add games into a most wanted list, and save listings for games that might or might not be correlated to their wanted list for future purchase. This way, collectors can have an easier time with managing their collection with tables and relationships. The project will be built using the following software:
- Node.js
- Express.js
- SQLite
- bcrypt
- JWT

## Database Design

The Database wll contain the following tables:

### Collection
- id
- gameName (NOT `NULL`)
- mediaType (NOT `NULL`)
- platform
- genre
- releaseYear
- dateAdded

### WantedList
- id
- gameName (NOT `NULL`)
- mediaType (NOT `NULL`)
- platform
- genre
- releaseYear
- averagePrice (NOT `NULL`)
- dateAdded

### SavedList
- id
- gameName (NOT `NULL`)
- mediaType (NOT `NULL`)
- platform
- genre
- releaseYear
- price (NOT `NULL`)
- vendor (NOT `NULL`)
- link
- dateAdded

### Users
Note: `NULL` values cannot be entered in this table.
- id
- name
- email
- password
- role


## Users
- `viewer`: Only permitted to send GET requests the currentCollection and wantedList
- `manager`: Can view and create data for the currentCollection, wantedList, and savedListings tables. Can modify data for the wantedList and savedListings tables. Can not delete data from any table.
- `admin`: Can view, create, modify, and delete data from any table. Has access to users table.

## Authentication Strategy

Access to any endpoint on the server requires a user account, with the exception of the root endpoint, which acts as a ‘home’ route. <br>

New users will register through the ‘/register’ endpoint. They will specify their name, email, and password. Upon a successful register, they will initially be given the ‘viewer’ role. If the user needs to be assigned the ‘manager’ role, an ‘admin’ user will need to change their role. <br>

Users will use the ‘/login’ endpoint to log in and recieve their token. From there, they can access any endpoint on the server that their role allows.

## API Endpoints

- `/`: The root endpoint. Acts as a “home” page instructing users to log in or register.
- `/api/register`: Register a new user account
- `/api/login`: Login using a user’s email and password
- `/api/logout`: Logout and dispose a users authentication token
- `/api/profile`: Fetch info of logged in user
- `/api/password`: Update a users password (requires a users's current password)
- `/api/collection`: The endpoint which accesses the `Collection` table
- `/api/wanted`: The endpoint which accesses the `WantedList` table
- `/api/saved`: The endpoint which accesses the `SavedList` table
- `/api/users`: The endpoint which accesses the `Users` table (admin only)