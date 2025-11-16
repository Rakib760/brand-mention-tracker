const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');

// Get mentions with filtering and pagination
router.get('/', auth, async (req, res) => {
  try {
    const { 
      brand, 
      sentiment, 
      source, 
      page = 1, 
      limit = 20,
      sortBy = 'timestamp',
      sortOrder = 'desc'
    } = req.query;

    // Mock data - replace with actual database queries
    const mockMentions = [
      {
        _id: '1',
        brand: 'Nike',
        source: 'twitter',
        sentiment: 'positive',
        content: 'Just got my new Nike shoes and they are amazing! Best purchase ever!',
        author: 'john_doe',
        timestamp: new Date('2024-01-15T10:30:00Z'),
        engagement: {
          likes: 45,
          shares: 12,
          comments: 8
        },
        url: 'https://twitter.com/john_doe/status/123456',
        topics: ['shoes', 'fashion', 'sports']
      },
      {
        _id: '2',
        brand: 'Apple',
        source: 'reddit',
        sentiment: 'neutral',
        content: 'The new iPhone has some interesting features but the price is a bit high.',
        author: 'tech_enthusiast',
        timestamp: new Date('2024-01-15T09:15:00Z'),
        engagement: {
          likes: 23,
          shares: 5,
          comments: 15
        },
        url: 'https://reddit.com/r/technology/comments/123456',
        topics: ['technology', 'iphone', 'mobile']
      },
      {
        _id: '3',
        brand: 'Google',
        source: 'news',
        sentiment: 'positive',
        content: 'Google announces breakthrough in AI research that could revolutionize search.',
        author: 'Tech News',
        timestamp: new Date('2024-01-14T16:45:00Z'),
        engagement: {
          likes: 156,
          shares: 89,
          comments: 42
        },
        url: 'https://example.com/google-ai-breakthrough',
        topics: ['ai', 'technology', 'search']
      }
    ];

    // Apply filters
    let filteredMentions = mockMentions.filter(mention => {
      if (brand && mention.brand !== brand) return false;
      if (sentiment && mention.sentiment !== sentiment) return false;
      if (source && mention.source !== source) return false;
      return true;
    });

    // Apply sorting
    filteredMentions.sort((a, b) => {
      const aValue = a[sortBy];
      const bValue = b[sortBy];
      if (sortOrder === 'desc') {
        return new Date(bValue) - new Date(aValue);
      }
      return new Date(aValue) - new Date(bValue);
    });

    // Apply pagination
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const paginatedMentions = filteredMentions.slice(startIndex, endIndex);

    res.json({
      success: true,
      message: 'Mentions fetched successfully',
      data: {
        mentions: paginatedMentions,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: filteredMentions.length,
          totalPages: Math.ceil(filteredMentions.length / limit)
        }
      }
    });

  } catch (error) {
    console.error('Get mentions error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching mentions'
    });
  }
});

// Collect new mentions
router.post('/collect', auth, async (req, res) => {
  try {
    // Mock collection process
    console.log('Starting mention collection...');
    
    // Simulate API calls and data processing
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    res.json({
      success: true,
      message: 'Mention collection completed successfully',
      data: {
        newMentions: 15,
        brands: ['Nike', 'Apple', 'Google'],
        duration: 2000
      }
    });

  } catch (error) {
    console.error('Collection error:', error);
    res.status(500).json({
      success: false,
      message: 'Error collecting mentions'
    });
  }
});

module.exports = router;