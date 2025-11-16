// routes/auth.js
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { auth } = require('../middleware/auth');
const rateLimit = require('express-rate-limit');

const router = express.Router();

// Register new user
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, company, brands } = req.body;

    // Validation
    if (!name || !email || !password || !company) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields: name, email, password, company'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long'
      });
    }

    // Check if user already exists
    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(409).json({
        success: false,
        message: 'User already exists with this email address'
      });
    }

    // Create new user
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      company: company.trim(),
      brands: brands || [],
      profile: {
        industry: req.body.industry,
        companySize: req.body.companySize
      }
    });

    // Generate token
    const token = generateToken(user._id);

    // Update login stats
    await user.updateLoginStats();

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        company: user.company,
        brands: user.getActiveBrands(),
        role: user.role,
        subscription: user.subscription,
        profile: user.profile,
        isTrialActive: user.isTrialActive,
        trialDaysLeft: user.trialDaysLeft,
        token
      }
    });

  } catch (error) {
    console.error('Registration error:', error);
    
    // Handle duplicate key errors
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'User already exists with this email address'
      });
    }

    // Handle validation errors
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: messages
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error during registration',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Login user
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log('🔐 Login request received:', { 
      email: email ? email.substring(0, 10) + '...' : 'undefined',
      hasPassword: !!password 
    });

    // Basic validation
    if (!email || !password) {
      console.log('❌ Missing email or password');
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password'
      });
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      console.log('❌ Invalid email format:', email);
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address'
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    console.log('🔍 Looking for user with email:', normalizedEmail);
    
    // Check for user email (include password for verification)
    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    
    if (!user) {
      console.log('❌ User not found for email:', normalizedEmail);
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    console.log('✅ User found:', { 
      id: user._id, 
      name: user.name,
      status: user.status 
    });
    
    console.log('🔑 Checking password...');
    
    // Verify password
    const isPasswordValid = await user.matchPassword(password);
    
    if (!isPasswordValid) {
      console.log('❌ Invalid password for user:', normalizedEmail);
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    console.log('✅ Password verified successfully');

    // Check if user account is active
    if (user.status !== 'active') {
      console.log('❌ User account not active:', normalizedEmail, 'Status:', user.status);
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated. Please contact support.'
      });
    }

    console.log('✅ Account is active, generating token...');
    
    // Generate token
    const token = generateToken(user._id);

    console.log('📊 Updating login stats...');
    
    // Update login stats
    try {
      await user.updateLoginStats();
      console.log('✅ Login stats updated');
    } catch (statsError) {
      console.warn('⚠️ Could not update login stats:', statsError.message);
    }

    // Prepare safe user data without password
    const userData = {
      _id: user._id,
      name: user.name,
      email: user.email,
      company: user.company,
      brands: user.brands || [],
      role: user.role,
      subscription: user.subscription,
      profile: user.profile || {},
      preferences: user.preferences || {},
      isTrialActive: user.isTrialActive,
      trialDaysLeft: user.trialDaysLeft,
      lastLogin: user.lastLogin
    };

    console.log('✅ Login successful for:', normalizedEmail);
    
    res.json({
      success: true,
      message: 'Login successful',
      data: {
        ...userData,
        token
      }
    });

  } catch (error) {
    console.error('💥 Login error in backend:', error);
    
    // Handle validation errors specifically
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      console.log('❌ Validation errors:', messages);
      return res.status(400).json({
        success: false,
        message: 'Data validation failed',
        errors: messages
      });
    }

    // Handle other errors
    console.error('❌ Server error during login:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error during login',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get current user
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      data: user
    });

  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching user data',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Generate JWT
const generateToken = (id) => {
  return jwt.sign(
    { id }, 
    process.env.JWT_SECRET || 'fallback_secret', 
    {
      expiresIn: process.env.JWT_EXPIRE || '30d',
    }
  );
};

module.exports = router;