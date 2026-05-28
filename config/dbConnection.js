const Pool = require('pg').Pool;

// const pool = new Pool({
//     user: 'postgres',
//     host: 'localhost',
//     database: 'text_compare',
//     password: '123456',
//     port: 5432,
// });

const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'text_compare',
    password: 'Espire123',
    port: 5432,
});

module.exports = pool;