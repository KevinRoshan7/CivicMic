const { createClient } = require('redis');

let client;

const connectRedis = async () => {
  try {
    client = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
    client.on('error', (err) => console.error('Redis error:', err));
    await client.connect();
    console.log('✅  Redis connected');
  } catch (err) {
    console.warn('⚠️  Redis unavailable — OTP will use in-memory fallback:', err.message);
    client = null;
  }
};

const getRedis = () => client;

module.exports = connectRedis;
module.exports.getRedis = getRedis;
