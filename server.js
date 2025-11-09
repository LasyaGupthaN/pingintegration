// server.js - Simple Ping + Shopify Integration Demo
const express = require('express');
const axios = require('axios');
const session = require('express-session');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'fallback-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));

// Check if user is authenticated
function isAuthenticated(req, res, next) {
  if (req.session.user) {
    next();
  } else {
    res.redirect('/login');
  }
}

// LOGIN PAGE
app.get('/login', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Ping + Shopify Demo</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          min-height: 100vh;
          display: flex;
          justify-content: center;
          align-items: center;
        }
        .container {
          background: white;
          padding: 50px;
          border-radius: 20px;
          box-shadow: 0 20px 60px rgba(0,0,0,0.3);
          text-align: center;
          max-width: 400px;
        }
        h1 { color: #333; margin-bottom: 10px; font-size: 32px; }
        .subtitle { color: #666; margin-bottom: 40px; font-size: 16px; }
        .demo-badge {
          background: #ffd700;
          color: #333;
          padding: 8px 16px;
          border-radius: 20px;
          font-size: 12px;
          font-weight: bold;
          display: inline-block;
          margin-bottom: 30px;
        }
        .btn {
          background: #667eea;
          color: white;
          padding: 16px 40px;
          border: none;
          border-radius: 10px;
          font-size: 18px;
          font-weight: bold;
          cursor: pointer;
          text-decoration: none;
          display: inline-block;
          transition: all 0.3s;
        }
        .btn:hover {
          background: #5568d3;
          transform: translateY(-2px);
          box-shadow: 0 5px 15px rgba(102, 126, 234, 0.4);
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="demo-badge">🎯 PROTOTYPE DEMO</div>
        <h1>🔐 Secure Login</h1>
        <p class="subtitle">Ping Identity + Shopify Integration</p>
        <a href="/auth/ping" class="btn">🚀 Login with Ping</a>
      </div>
    </body>
    </html>
  `);
});

// START PING LOGIN
app.get('/auth/ping', (req, res) => {
  try {
    console.log('🔐 Starting Ping authentication...');
    
    const state = crypto.randomBytes(16).toString('hex');
    const nonce = crypto.randomBytes(16).toString('hex');
    
    req.session.authState = state;
    req.session.authNonce = nonce;
    
    const authUrl = new URL(process.env.PING_AUTH_ENDPOINT);
    authUrl.searchParams.append('client_id', process.env.PING_CLIENT_ID);
    authUrl.searchParams.append('redirect_uri', process.env.PING_REDIRECT_URI);
    authUrl.searchParams.append('response_type', 'code');
    authUrl.searchParams.append('scope', 'openid profile email');
    authUrl.searchParams.append('state', state);
    authUrl.searchParams.append('nonce', nonce);
    
    console.log('🔗 Redirecting to:', authUrl.toString());
    res.redirect(authUrl.toString());
  } catch (error) {
    console.error('❌ Error creating auth URL:', error);
    res.status(500).send('<h1>Error</h1><p>Failed to start authentication. Check console logs.</p><a href="/login">Back to Login</a>');
  }
});

// PING CALLBACK
app.get('/auth/callback', async (req, res) => {
  const { code, state, error } = req.query;
  
  console.log('✅ Callback received!');
  
  if (error) {
    console.error('❌ Auth error:', error);
    return res.status(400).send(`<h1>Authentication Failed</h1><p>Error: ${error}</p><a href="/login">Try Again</a>`);
  }
  
  if (!state || state !== req.session.authState) {
    console.error('❌ State mismatch');
    return res.status(400).send('<h1>Security Error</h1><p>Invalid state parameter</p><a href="/login">Try Again</a>');
  }
  
  if (!code) {
    console.error('❌ No code received');
    return res.status(400).send('<h1>Error</h1><p>No authorization code received</p><a href="/login">Try Again</a>');
  }
  
  try {
    console.log('🔄 Exchanging code for token...');
    
    const tokenResponse = await axios.post(
      process.env.PING_TOKEN_ENDPOINT,
      new URLSearchParams({
        grant_type: 'authorization_code',
        code: code,
        redirect_uri: process.env.PING_REDIRECT_URI,
        client_id: process.env.PING_CLIENT_ID,
        client_secret: process.env.PING_CLIENT_SECRET
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      }
    );
    
    const { access_token } = tokenResponse.data;
    console.log('✅ Got access token!');
    
    console.log('👤 Fetching user info...');
    const userInfoResponse = await axios.get(
      process.env.PING_USERINFO_ENDPOINT,
      {
        headers: { 'Authorization': `Bearer ${access_token}` }
      }
    );
    
    const userInfo = userInfoResponse.data;
    console.log('✅ User authenticated:', userInfo.email || userInfo.sub);
    
    req.session.user = {
      id: userInfo.sub,
      email: userInfo.email || 'N/A',
      name: userInfo.name || userInfo.email || userInfo.sub,
      accessToken: access_token
    };
    
    console.log('🎉 Login successful!');
    res.redirect('/dashboard');
    
  } catch (error) {
    console.error('❌ Token exchange error:', error.response?.data || error.message);
    res.status(500).send(`
      <h1>Authentication Failed</h1>
      <p>Could not complete login process.</p>
      <pre>${JSON.stringify(error.response?.data || error.message, null, 2)}</pre>
      <a href="/login">Try Again</a>
    `);
  }
});

// DASHBOARD
app.get('/dashboard', isAuthenticated, (req, res) => {
  const user = req.session.user;
  console.log('📊 Dashboard accessed by:', user.email);
  
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Dashboard</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', sans-serif; background: #f5f7fa; min-height: 100vh; }
        .header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white; padding: 30px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        .header h1 { margin-bottom: 5px; }
        .container { max-width: 1200px; margin: 30px auto; padding: 0 20px; }
        .welcome-card {
          background: white; padding: 30px; border-radius: 15px;
          box-shadow: 0 2px 10px rgba(0,0,0,0.05); margin-bottom: 30px;
        }
        .user-info { background: #f8f9fa; padding: 15px; border-radius: 10px; margin: 15px 0; }
        .btn {
          background: #667eea; color: white; padding: 12px 24px;
          border: none; border-radius: 8px; font-size: 16px; cursor: pointer;
          margin-right: 10px; margin-bottom: 10px; transition: all 0.3s;
        }
        .btn:hover { background: #5568d3; transform: translateY(-2px); }
        .btn-logout { background: #dc3545; }
        .btn-logout:hover { background: #c82333; }
        #loading { text-align: center; padding: 40px; color: #666; display: none; }
        .spinner {
          border: 3px solid #f3f3f3; border-top: 3px solid #667eea;
          border-radius: 50%; width: 40px; height: 40px;
          animation: spin 1s linear infinite; margin: 20px auto;
        }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        .products-grid {
          display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 20px; margin-top: 20px;
        }
        .product-card {
          background: white; border-radius: 15px; padding: 20px;
          box-shadow: 0 2px 10px rgba(0,0,0,0.05); transition: transform 0.3s;
        }
        .product-card:hover { transform: translateY(-5px); }
        .product-price { font-size: 24px; color: #667eea; font-weight: bold; margin: 10px 0; }
        #results { background: white; padding: 30px; border-radius: 15px; }
        .success-badge { background: #28a745; color: white; padding: 10px 20px; border-radius: 20px; display: inline-block; margin-bottom: 20px; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>🎉 Welcome to Your Dashboard!</h1>
        <p>Successfully authenticated via Ping Identity</p>
      </div>
      <div class="container">
        <div class="welcome-card">
          <div class="success-badge">✅ Authentication Successful</div>
          <h2>Hello, ${user.name}! 👋</h2>
          <div class="user-info">
            <strong>📧 Email:</strong> ${user.email}<br>
            <strong>🔑 User ID:</strong> ${user.id}<br>
            <strong>🔐 Status:</strong> Authenticated via Ping Identity
          </div>
          <h3 style="margin-top: 30px;">🛍️ Shopify Integration Demo</h3>
          <p style="margin: 15px 0;">Click to fetch products from your Shopify store:</p>
          <button class="btn" onclick="fetchProducts()">📦 Load Shopify Products</button>
          <button class="btn btn-logout" onclick="logout()">🚪 Logout</button>
        </div>
        <div id="loading"><div class="spinner"></div><p>Loading products...</p></div>
        <div id="results"></div>
      </div>
      <script>
        async function fetchProducts() {
          document.getElementById('loading').style.display = 'block';
          document.getElementById('results').innerHTML = '';
          try {
            const response = await fetch('/api/shopify/products');
            const data = await response.json();
            document.getElementById('loading').style.display = 'none';
            if (data.error) {
              document.getElementById('results').innerHTML = 
                '<div style="padding: 20px; background: #f8d7da; color: #721c24; border-radius: 10px;"><strong>❌ Error:</strong> ' + data.error + '</div>';
              return;
            }
            displayProducts(data.products);
          } catch (error) {
            document.getElementById('loading').style.display = 'none';
            document.getElementById('results').innerHTML = 
              '<div style="padding: 20px; background: #f8d7da; color: #721c24; border-radius: 10px;"><strong>❌ Error:</strong> Failed to fetch</div>';
          }
        }
        function displayProducts(products) {
          if (!products || products.length === 0) {
            document.getElementById('results').innerHTML = '<div style="text-align: center; padding: 40px;"><h3>📭 No products found</h3><p>Add products in your Shopify admin!</p></div>';
            return;
          }
          let html = '<h2>🛍️ Your Shopify Products</h2><p>Found ' + products.length + ' products</p><div class="products-grid">';
          products.forEach(product => {
            const price = product.variants && product.variants[0] ? product.variants[0].price : '0.00';
            html += '<div class="product-card"><h3>' + product.title + '</h3><div class="product-price">$' + price + '</div></div>';
          });
          html += '</div>';
          document.getElementById('results').innerHTML = html;
        }
        function logout() { if (confirm('Logout?')) window.location.href = '/logout'; }
      </script>
    </body>
    </html>
  `);
});

// SHOPIFY API
app.get('/api/shopify/products', isAuthenticated, async (req, res) => {
  console.log('🛍️ Fetching products from Shopify...');
  try {
    const response = await axios.get(
      `https://${process.env.SHOPIFY_SHOP_DOMAIN}/admin/api/2024-01/products.json`,
      {
        headers: {
          'X-Shopify-Access-Token': process.env.SHOPIFY_ACCESS_TOKEN,
          'Content-Type': 'application/json'
        }
      }
    );
    console.log(`✅ Found ${response.data.products.length} products`);
    res.json(response.data);
  } catch (error) {
    console.error('❌ Shopify error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Failed to fetch products from Shopify' });
  }
});

// LOGOUT
app.get('/logout', (req, res) => {
  console.log('👋 User logged out');
  req.session.destroy();
  res.redirect('/login');
});

// START SERVER
app.listen(PORT, () => {
  console.log('\n🚀 ============================================');
  console.log('🎉 Server is running successfully!');
  console.log(`🌐 Open your browser: http://localhost:${PORT}/login`);
  console.log('🔐 Ping + Shopify Integration Demo');
  console.log('============================================\n');
});