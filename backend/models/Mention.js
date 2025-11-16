const mongoose = require('mongoose');

const mentionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User reference is required'],
    index: true
  },
  brand: {
    type: String,
    required: [true, 'Brand name is required'],
    trim: true,
    maxlength: [100, 'Brand name cannot exceed 100 characters'],
    index: true
  },
  content: {
    type: String,
    required: [true, 'Content is required'],
    trim: true,
    maxlength: [5000, 'Content cannot exceed 5000 characters']
  },
  source: {
    type: String,
    required: [true, 'Source is required'],
    enum: {
      values: ['twitter', 'reddit', 'news', 'blog', 'forum', 'instagram', 'facebook', 'youtube', 'other'],
      message: '{VALUE} is not a supported source'
    },
    index: true
  },
  sourceUrl: {
    type: String,
    required: [true, 'Source URL is required'],
    validate: {
      validator: function(url) {
        // Basic URL validation
        try {
          new URL(url);
          return true;
        } catch (error) {
          return false;
        }
      },
      message: 'Invalid URL format'
    },
    maxlength: [500, 'Source URL cannot exceed 500 characters']
  },
  author: {
    type: String,
    trim: true,
    maxlength: [100, 'Author name cannot exceed 100 characters'],
    index: true
  },
  authorProfileUrl: {
    type: String,
    validate: {
      validator: function(url) {
        if (!url) return true; // Optional field
        try {
          new URL(url);
          return true;
        } catch (error) {
          return false;
        }
      },
      message: 'Invalid author profile URL format'
    },
    maxlength: [500, 'Author profile URL cannot exceed 500 characters']
  },
  sentiment: {
    type: String,
    required: [true, 'Sentiment is required'],
    enum: {
      values: ['positive', 'negative', 'neutral'],
      message: '{VALUE} is not a supported sentiment'
    },
    index: true
  },
  sentimentScore: {
    type: Number,
    required: [true, 'Sentiment score is required'],
    min: [-1, 'Sentiment score cannot be less than -1'],
    max: [1, 'Sentiment score cannot be greater than 1'],
    validate: {
      validator: function(score) {
        return Number.isFinite(score);
      },
      message: 'Sentiment score must be a valid number'
    }
  },
  confidence: {
    type: Number,
    default: 0.8,
    min: [0, 'Confidence cannot be less than 0'],
    max: [1, 'Confidence cannot be greater than 1'],
    validate: {
      validator: function(confidence) {
        return Number.isFinite(confidence);
      },
      message: 'Confidence must be a valid number'
    }
  },
  language: {
    type: String,
    default: 'en',
    maxlength: [10, 'Language code cannot exceed 10 characters']
  },
  country: {
    type: String,
    maxlength: [2, 'Country code must be 2 characters'],
    uppercase: true,
    trim: true
  },
  topics: [{
    type: String,
    trim: true,
    maxlength: [50, 'Topic cannot exceed 50 characters']
  }],
  keywords: [{
    type: String,
    trim: true,
    maxlength: [50, 'Keyword cannot exceed 50 characters']
  }],
  engagement: {
    likes: {
      type: Number,
      default: 0,
      min: 0
    },
    shares: {
      type: Number,
      default: 0,
      min: 0
    },
    comments: {
      type: Number,
      default: 0,
      min: 0
    },
    views: {
      type: Number,
      default: 0,
      min: 0
    },
    reach: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  timestamp: {
    type: Date,
    required: [true, 'Timestamp is required'],
    validate: {
      validator: function(date) {
        return date <= new Date();
      },
      message: 'Timestamp cannot be in the future'
    },
    index: true
  },
  isSpike: {
    type: Boolean,
    default: false,
    index: true
  },
  isProcessed: {
    type: Boolean,
    default: false
  },
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for total engagement score
mentionSchema.virtual('engagement.total').get(function() {
  return (this.engagement.likes || 0) + 
         (this.engagement.shares || 0) + 
         (this.engagement.comments || 0);
});

// Compound indexes for common query patterns
mentionSchema.index({ user: 1, timestamp: -1 });
mentionSchema.index({ user: 1, brand: 1, timestamp: -1 });
mentionSchema.index({ user: 1, sentiment: 1, timestamp: -1 });
mentionSchema.index({ user: 1, source: 1, timestamp: -1 });
mentionSchema.index({ user: 1, isSpike: 1, timestamp: -1 });
mentionSchema.index({ brand: 1, timestamp: -1 });
mentionSchema.index({ timestamp: -1 });

// Text search index for content and brand
mentionSchema.index({
  content: 'text',
  brand: 'text',
  author: 'text',
  topics: 'text'
});

// Static method to get mentions by date range
mentionSchema.statics.findByDateRange = function(userId, startDate, endDate, options = {}) {
  const query = {
    user: userId,
    timestamp: {
      $gte: startDate,
      $lte: endDate
    }
  };

  if (options.brand) {
    query.brand = options.brand;
  }
  if (options.sentiment) {
    query.sentiment = options.sentiment;
  }
  if (options.source) {
    query.source = options.source;
  }

  return this.find(query)
    .sort({ timestamp: -1 })
    .limit(options.limit || 1000);
};

// Instance method to check if mention is recent (last 24 hours)
mentionSchema.methods.isRecent = function() {
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return this.timestamp > twentyFourHoursAgo;
};

// Middleware to validate sentiment score matches sentiment
mentionSchema.pre('save', function(next) {
  if (this.sentiment === 'positive' && this.sentimentScore <= 0) {
    next(new Error('Positive sentiment must have a positive sentiment score'));
  } else if (this.sentiment === 'negative' && this.sentimentScore >= 0) {
    next(new Error('Negative sentiment must have a negative sentiment score'));
  } else if (this.sentiment === 'neutral' && (this.sentimentScore < -0.2 || this.sentimentScore > 0.2)) {
    next(new Error('Neutral sentiment should have a sentiment score close to zero'));
  }
  next();
});

module.exports = mongoose.model('Mention', mentionSchema);