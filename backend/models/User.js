const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [100, 'Name cannot exceed 100 characters'],
    minlength: [2, 'Name must be at least 2 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    validate: {
      validator: function(email) {
        // Basic email validation
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      },
      message: 'Please provide a valid email address'
    },
    maxlength: [255, 'Email cannot exceed 255 characters']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false // Don't include password in queries by default
  },
  company: {
    type: String,
    required: [true, 'Company name is required'],
    trim: true,
    maxlength: [100, 'Company name cannot exceed 100 characters']
  },
  role: {
    type: String,
    enum: {
      values: ['user', 'admin', 'moderator'],
      message: '{VALUE} is not a valid role'
    },
    default: 'user'
  },
  brands: [{
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: [50, 'Brand name cannot exceed 50 characters']
    },
    isActive: {
      type: Boolean,
      default: true
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  subscription: {
    plan: {
      type: String,
      enum: ['free', 'starter', 'professional', 'enterprise'],
      default: 'free'
    },
    status: {
      type: String,
      enum: ['active', 'canceled', 'expired', 'trial'],
      default: 'trial'
    },
    trialEndsAt: {
      type: Date,
      default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) // 14 days trial
    },
    features: {
      maxBrands: {
        type: Number,
        default: 3
      },
      maxMentionsPerMonth: {
        type: Number,
        default: 1000
      },
      realTimeMonitoring: {
        type: Boolean,
        default: false
      },
      advancedAnalytics: {
        type: Boolean,
        default: false
      },
      apiAccess: {
        type: Boolean,
        default: false
      }
    }
  },
  profile: {
    avatar: String,
    phone: String,
    website: String,
    location: String,
    industry: String,
    companySize: {
      type: String,
      enum: ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+']
    }
  },
  preferences: {
    emailNotifications: {
      type: Boolean,
      default: true
    },
    weeklyReports: {
      type: Boolean,
      default: true
    },
    sentimentAlerts: {
      type: Boolean,
      default: true
    },
    spikeAlerts: {
      type: Boolean,
      default: true
    },
    language: {
      type: String,
      default: 'en'
    },
    timezone: {
      type: String,
      default: 'UTC'
    }
  },
  lastLogin: {
    type: Date
  },
  loginCount: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'suspended'],
    default: 'active'
  },
  emailVerified: {
    type: Boolean,
    default: false
  },
  verificationToken: String,
  resetPasswordToken: String,
  resetPasswordExpires: Date
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
userSchema.index({ email: 1 });
userSchema.index({ status: 1 });
userSchema.index({ 'subscription.plan': 1 });
userSchema.index({ 'subscription.status': 1 });
userSchema.index({ createdAt: -1 });

// Virtual for active brands count
userSchema.virtual('activeBrandsCount').get(function() {
  return this.brands.filter(brand => brand.isActive).length;
});

// Virtual for checking if trial is active
userSchema.virtual('isTrialActive').get(function() {
  return this.subscription.status === 'trial' && new Date() < this.subscription.trialEndsAt;
});

// Virtual for days left in trial
userSchema.virtual('trialDaysLeft').get(function() {
  if (this.subscription.status !== 'trial') return 0;
  const now = new Date();
  const trialEnd = new Date(this.subscription.trialEndsAt);
  const diffTime = trialEnd - now;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
});

// Pre-save middleware for password hashing
userSchema.pre('save', async function(next) {
  // Only run if password was modified
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Pre-save middleware for email normalization
userSchema.pre('save', function(next) {
  if (this.isModified('email') && this.email) {
    this.email = this.email.toLowerCase().trim();
  }
  next();
});

// Pre-save middleware to clean up brands and ensure proper formatting
userSchema.pre('save', function(next) {
  // Ensure all brands have required fields
  if (this.brands && Array.isArray(this.brands)) {
    this.brands = this.brands.map(brand => {
      if (typeof brand === 'string') {
        // If brand is just a string, convert to object
        return {
          name: brand.trim(),
          isActive: true,
          createdAt: new Date()
        };
      } else if (brand && typeof brand === 'object') {
        // Ensure the brand object has all required fields
        return {
          name: brand.name ? brand.name.trim() : '',
          isActive: brand.isActive !== undefined ? brand.isActive : true,
          createdAt: brand.createdAt || new Date()
        };
      }
      return brand;
    }).filter(brand => brand.name && brand.name.trim() !== ''); // Remove brands with empty names
  }
  next();
});

// Instance method to check password
userSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Instance method to check if user can add more brands
userSchema.methods.canAddBrand = function() {
  const maxBrands = this.subscription.features.maxBrands;
  const activeBrandsCount = this.brands.filter(brand => brand.isActive).length;
  return activeBrandsCount < maxBrands;
};

// Instance method to get active brands with proper formatting
userSchema.methods.getActiveBrands = function() {
  return this.brands.filter(brand => brand.isActive).map(brand => ({
    name: brand.name,
    isActive: brand.isActive,
    createdAt: brand.createdAt
  }));
};

// Instance method to update login stats
userSchema.methods.updateLoginStats = function() {
  this.lastLogin = new Date();
  this.loginCount += 1;
  return this.save();
};

// Static method to find by email
userSchema.statics.findByEmail = function(email) {
  return this.findOne({ email: email.toLowerCase().trim() });
};

// Static method to get users by subscription plan
userSchema.statics.findBySubscriptionPlan = function(plan) {
  return this.find({ 'subscription.plan': plan });
};

// Static method to check if email exists
userSchema.statics.emailExists = async function(email) {
  const user = await this.findOne({ email: email.toLowerCase().trim() });
  return !!user;
};

module.exports = mongoose.model('User', userSchema);