// import mysql from "mysql2/promise";
// import dotenv from "dotenv";

// dotenv.config();

// const pool = mysql.createPool({
//     host: process.env.DB_HOST,
//     port: Number(process.env.DB_PORT),
//     user: process.env.DB_USER,
//     password: process.env.DB_PASSWORD,
//     database: process.env.DB_NAME,

//     // Fix MySQL authentication error
//     ssl: false,
//     allowPublicKeyRetrieval: true,

//     waitForConnections: true,
//     connectionLimit: 10,
//     queueLimit: 0
// });

// export default pool;


import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 4000,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,

    // TiDB Cloud needs SSL. Local MySQL runs without it.
    ssl: process.env.DB_SSL === "true"
        ? { minVersion: "TLSv1.2", rejectUnauthorized: true }
        : undefined,

    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0
});

// TiDB rejects "LIMIT ?" in execute(), so run those queries with query().
const execute = pool.execute.bind(pool);

pool.execute = (sql, values) => {
    if (!/\bLIMIT\s+\?/i.test(sql)) {
        return execute(sql, values);
    }

    // LIMIT and OFFSET are the last values, and must be numbers.
    const count = /\bOFFSET\s+\?/i.test(sql) ? 2 : 1;
    const params = [
        ...values.slice(0, -count),
        ...values.slice(-count).map(Number)
    ];

    return pool.query(sql, params);
};

export default pool;