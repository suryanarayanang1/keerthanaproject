const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware for parsing form data and JSON
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Initialize SQLite Relational Database
const dbPath = path.join(__dirname, 'database.db');
console.log(`Connecting to SQLite relational database at: ${dbPath}`);

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Failed to connect to SQLite database:', err.message);
    } else {
        console.log('Connected to SQLite relational database successfully.');
    }
});

// Setup relational database tables
db.serialize(() => {
    // Create users table
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            fullName TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, (err) => {
        if (err) console.error('Error creating users table:', err.message);
    });

    // Create contact queries table
    db.run(`
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            message TEXT NOT NULL,
            createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, (err) => {
        if (err) console.error('Error creating messages table:', err.message);
    });
});

// Authentication Middleware checking for loggedIn cookie
function checkAuth(req, res, next) {
    const cookieHeader = req.headers.cookie || '';
    if (cookieHeader.includes('loggedIn=true')) {
        next();
    } else {
        console.log('Unauthorized access attempt: Redirecting to login.');
        res.redirect('/login.html');
    }
}

// Redirect root URL directly to login page
app.get('/', (req, res) => {
    res.redirect('/login.html');
});

// Logout Route
app.get('/logout', (req, res) => {
    console.log('Logging user out.');
    res.setHeader('Set-Cookie', 'loggedIn=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly');
    res.redirect('/login.html');
});

// Protected HTML Routes (enforced by checkAuth middleware)
app.get('/home.html', checkAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'home.html'));
});

app.get('/main.html', checkAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'main.html'));
});

app.get('/contact.html', checkAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'contact.html'));
});

// Serve public HTML pages directly
app.get('/login.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/register.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

// Serve remaining static assets (after custom routes)
app.use(express.static(path.join(__dirname, 'public')));

// POST Route for Registration (Insert into users table)
app.post('/register', (req, res) => {
    const { fullName, email, username, password } = req.body;

    const emailClean = email.trim().toLowerCase();
    const userClean = username.trim().toLowerCase();

    // Check if user already exists
    db.get('SELECT id FROM users WHERE email = ? OR username = ?', [emailClean, userClean], (err, row) => {
        if (err) {
            console.error('Database selection error during registration:', err.message);
            return res.status(500).send('Database error.');
        }

        if (row) {
            console.log(`Registration failed: username or email exists (${userClean} / ${emailClean})`);
            return res.redirect('/register.html?error=exists');
        }

        // Insert new user profile
        db.run(
            'INSERT INTO users (fullName, email, username, password) VALUES (?, ?, ?, ?)',
            [fullName.trim(), emailClean, userClean, password],
            (err) => {
                if (err) {
                    console.error('Database insertion error during registration:', err.message);
                    return res.status(500).send('Error saving user data.');
                }
                console.log(`Successfully registered new user: ${userClean}`);
                res.redirect('/login.html?registered=true');
            }
        );
    });
});

// POST Route for Login (Verify against admin details or users table)
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const userClean = username.trim().toLowerCase();

    // 1. Check hardcoded admin credentials first
    if (userClean === 'admin' && password === 'admin123') {
        console.log('Admin user authenticated successfully via hardcoded details.');
        res.setHeader('Set-Cookie', 'loggedIn=true; Path=/; HttpOnly');
        return res.redirect('/home.html?login=success');
    }

    // 2. Query relational database for registered users
    db.get(
        'SELECT * FROM users WHERE (username = ? OR email = ?) AND password = ?',
        [userClean, userClean, password],
        (err, row) => {
            if (err) {
                console.error('Database query error during login:', err.message);
                return res.status(500).send('Database error.');
            }

            if (row) {
                console.log(`User logged in successfully via database: ${row.username}`);
                res.setHeader('Set-Cookie', 'loggedIn=true; Path=/; HttpOnly');
                res.redirect('/home.html?login=success');
            } else {
                console.log(`Failed login attempt for: ${username}`);
                res.redirect('/login.html?error=invalid');
            }
        }
    );
});

// POST Route for Contact Form Submit (Insert into messages table)
app.post('/contact', (req, res) => {
    const { name, email, message } = req.body;

    db.run(
        'INSERT INTO messages (name, email, message) VALUES (?, ?, ?)',
        [name.trim(), email.trim().toLowerCase(), message.trim()],
        (err) => {
            if (err) {
                console.error('Database insertion error during contact message save:', err.message);
                return res.status(500).send('Error saving contact query.');
            }
            console.log(`Saved contact form query from: ${email}`);
            res.redirect('/contact.html?submitted=true');
        }
    );
});

// Start the Express server
app.listen(PORT, () => {
    console.log(`\n======================================================`);
    console.log(`Study Notes Server is running!`);
    console.log(`Open your browser to: http://localhost:${PORT}`);
    console.log(`======================================================\n`);
});
