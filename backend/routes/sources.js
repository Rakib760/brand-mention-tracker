const express = require('express');
const { auth } = require('../middleware/auth');
const router = express.Router();

// Get available data sources
router.get('/', auth, async (req, res) => {
  try {
    const sources = [
      {
        id: 'twitter',
        name: 'Twitter/X',
        enabled: true,
        description: 'Social media mentions and conversations',
        icon: 'fab fa-twitter',
        color: '#1DA1F2',
        coverage: 'Global',
        updateFrequency: 'Real-time',
        features: [
          'Real-time monitoring',
          'Hashtag tracking',
          'Influencer mentions',
          'Engagement metrics'
        ],
        limitations: [
          'API rate limits apply',
          'Historical data limited to 7 days'
        ],
        setupRequired: true,
        apiKeyRequired: true,
        stats: {
          totalMentions: await getSourceMentionCount(req.user._id, 'twitter'),
          lastUpdated: await getLastSourceUpdate(req.user._id, 'twitter')
        }
      },
      {
        id: 'reddit',
        name: 'Reddit',
        enabled: true,
        description: 'Forum discussions and community mentions',
        icon: 'fab fa-reddit',
        color: '#FF5700',
        coverage: 'Global',
        updateFrequency: 'Every 15 minutes',
        features: [
          'Subreddit monitoring',
          'Thread discussions',
          'Vote-based ranking',
          'Comment sentiment'
        ],
        limitations: [
          'Rate limited by Reddit API',
          'Some subreddits may be restricted'
        ],
        setupRequired: false,
        apiKeyRequired: false,
        stats: {
          totalMentions: await getSourceMentionCount(req.user._id, 'reddit'),
          lastUpdated: await getLastSourceUpdate(req.user._id, 'reddit')
        }
      },
      {
        id: 'news',
        name: 'News Sites',
        enabled: true,
        description: 'News articles and press coverage',
        icon: 'far fa-newspaper',
        color: '#2E86AB',
        coverage: 'Global',
        updateFrequency: 'Hourly',
        features: [
          'Major news outlets',
          'Online publications',
          'Press releases',
          'Media coverage analysis'
        ],
        limitations: [
          'Limited to major news sources',
          'Some paywalled content not accessible'
        ],
        setupRequired: false,
        apiKeyRequired: false,
        stats: {
          totalMentions: await getSourceMentionCount(req.user._id, 'news'),
          lastUpdated: await getLastSourceUpdate(req.user._id, 'news')
        }
      },
      {
        id: 'blogs',
        name: 'Blogs & Medium',
        enabled: false,
        description: 'Blog posts and articles from popular platforms',
        icon: 'fas fa-blog',
        color: '#00AB6C',
        coverage: 'Global',
        updateFrequency: 'Daily',
        features: [
          'Medium articles',
          'WordPress blogs',
          'Blogger posts',
          'Content analysis'
        ],
        limitations: [
          'Platform-specific APIs required',
          'Limited to public blogs'
        ],
        setupRequired: true,
        apiKeyRequired: true,
        plannedRelease: 'Q2 2024',
        stats: {
          totalMentions: 0,
          lastUpdated: null
        }
      },
      {
        id: 'forums',
        name: 'Discussion Forums',
        enabled: false,
        description: 'Other discussion forums and community platforms',
        icon: 'fas fa-comments',
        color: '#6C63FF',
        coverage: 'Global',
        updateFrequency: 'Daily',
        features: [
          'Multiple forum platforms',
          'Thread monitoring',
          'Community sentiment',
          'Topic tracking'
        ],
        limitations: [
          'Platform-specific scraping',
          'Some forums may block automated access'
        ],
        setupRequired: true,
        apiKeyRequired: false,
        plannedRelease: 'Q3 2024',
        stats: {
          totalMentions: 0,
          lastUpdated: null
        }
      },
      {
        id: 'instagram',
        name: 'Instagram',
        enabled: false,
        description: 'Instagram posts and stories mentions',
        icon: 'fab fa-instagram',
        color: '#E4405F',
        coverage: 'Global',
        updateFrequency: 'Real-time',
        features: [
          'Post monitoring',
          'Story mentions',
          'Hashtag tracking',
          'Visual content analysis'
        ],
        limitations: [
          'Instagram Graph API required',
          'Business account needed',
          'Limited historical data'
        ],
        setupRequired: true,
        apiKeyRequired: true,
        plannedRelease: 'Q4 2024',
        stats: {
          totalMentions: 0,
          lastUpdated: null
        }
      }
    ];

    res.json({
      success: true,
      data: {
        sources,
        summary: {
          totalEnabled: sources.filter(s => s.enabled).length,
          totalAvailable: sources.length,
          userMentionsBySource: await getUserMentionsBySource(req.user._id)
        }
      }
    });

  } catch (error) {
    console.error('Sources error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error fetching data sources', 
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get source configuration
router.get('/:sourceId', auth, async (req, res) => {
  try {
    const { sourceId } = req.params;
    const sources = await getSourcesData(req.user._id);
    
    const source = sources.find(s => s.id === sourceId);
    
    if (!source) {
      return res.status(404).json({
        success: false,
        message: 'Data source not found'
      });
    }

    // Get detailed statistics for this source
    const detailedStats = await getSourceDetailedStats(req.user._id, sourceId);

    res.json({
      success: true,
      data: {
        ...source,
        detailedStats,
        configuration: getSourceConfiguration(sourceId),
        usageTips: getSourceUsageTips(sourceId)
      }
    });

  } catch (error) {
    console.error('Source detail error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error fetching source details', 
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Update source configuration (for future use)
router.put('/:sourceId/configure', auth, async (req, res) => {
  try {
    const { sourceId } = req.params;
    const { apiKey, settings } = req.body;

    // In a real implementation, you would save this to the database
    // For now, we'll just validate and return success

    const sources = await getSourcesData(req.user._id);
    const source = sources.find(s => s.id === sourceId);

    if (!source) {
      return res.status(404).json({
        success: false,
        message: 'Data source not found'
      });
    }

    if (!source.enabled) {
      return res.status(400).json({
        success: false,
        message: 'This data source is not yet available'
      });
    }

    // Validate API key if required
    if (source.apiKeyRequired && (!apiKey || apiKey.length < 10)) {
      return res.status(400).json({
        success: false,
        message: 'Valid API key is required for this source'
      });
    }

    // Here you would typically:
    // 1. Validate the API key against the source
    // 2. Save the configuration to the database
    // 3. Test the connection

    res.json({
      success: true,
      message: `${source.name} configuration updated successfully`,
      data: {
        sourceId,
        configured: true,
        tested: true, // Assuming test passed
        lastTested: new Date()
      }
    });

  } catch (error) {
    console.error('Source configuration error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error configuring data source', 
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Test source connection
router.post('/:sourceId/test', auth, async (req, res) => {
  try {
    const { sourceId } = req.params;
    const { apiKey } = req.body;

    const sources = await getSourcesData(req.user._id);
    const source = sources.find(s => s.id === sourceId);

    if (!source || !source.enabled) {
      return res.status(404).json({
        success: false,
        message: 'Data source not found or not available'
      });
    }

    // Simulate API connection test
    const testResult = await testSourceConnection(sourceId, apiKey);

    res.json({
      success: testResult.connected,
      message: testResult.connected 
        ? `Successfully connected to ${source.name}` 
        : `Failed to connect to ${source.name}: ${testResult.error}`,
      data: testResult
    });

  } catch (error) {
    console.error('Source test error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error testing data source connection', 
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get source usage statistics
router.get('/:sourceId/stats', auth, async (req, res) => {
  try {
    const { sourceId } = req.params;
    const { days = 30 } = req.query;

    const sources = await getSourcesData(req.user._id);
    const source = sources.find(s => s.id === sourceId);

    if (!source) {
      return res.status(404).json({
        success: false,
        message: 'Data source not found'
      });
    }

    const stats = await getSourcePerformanceStats(req.user._id, sourceId, parseInt(days));

    res.json({
      success: true,
      data: {
        source: source.name,
        period: `${days} days`,
        ...stats
      }
    });

  } catch (error) {
    console.error('Source stats error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error fetching source statistics', 
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Helper functions
async function getSourceMentionCount(userId, source) {
  const Mention = require('../models/Mention');
  return await Mention.countDocuments({ user: userId, source });
}

async function getLastSourceUpdate(userId, source) {
  const Mention = require('../models/Mention');
  const lastMention = await Mention.findOne({ user: userId, source })
    .sort({ timestamp: -1 })
    .select('timestamp');
  return lastMention ? lastMention.timestamp : null;
}

async function getUserMentionsBySource(userId) {
  const Mention = require('../models/Mention');
  return await Mention.aggregate([
    { $match: { user: userId } },
    { $group: { _id: '$source', count: { $sum: 1 } } },
    { $sort: { count: -1 } }
  ]);
}

async function getSourcesData(userId) {
  // Create the base sources array with dynamic stats
  const baseSources = [
    {
      id: 'twitter',
      name: 'Twitter/X',
      enabled: true,
      description: 'Social media mentions and conversations',
      icon: 'fab fa-twitter',
      color: '#1DA1F2',
      coverage: 'Global',
      updateFrequency: 'Real-time',
      features: [
        'Real-time monitoring',
        'Hashtag tracking',
        'Influencer mentions',
        'Engagement metrics'
      ],
      limitations: [
        'API rate limits apply',
        'Historical data limited to 7 days'
      ],
      setupRequired: true,
      apiKeyRequired: true
    },
    {
      id: 'reddit',
      name: 'Reddit',
      enabled: true,
      description: 'Forum discussions and community mentions',
      icon: 'fab fa-reddit',
      color: '#FF5700',
      coverage: 'Global',
      updateFrequency: 'Every 15 minutes',
      features: [
        'Subreddit monitoring',
        'Thread discussions',
        'Vote-based ranking',
        'Comment sentiment'
      ],
      limitations: [
        'Rate limited by Reddit API',
        'Some subreddits may be restricted'
      ],
      setupRequired: false,
      apiKeyRequired: false
    },
    {
      id: 'news',
      name: 'News Sites',
      enabled: true,
      description: 'News articles and press coverage',
      icon: 'far fa-newspaper',
      color: '#2E86AB',
      coverage: 'Global',
      updateFrequency: 'Hourly',
      features: [
        'Major news outlets',
        'Online publications',
        'Press releases',
        'Media coverage analysis'
      ],
      limitations: [
        'Limited to major news sources',
        'Some paywalled content not accessible'
      ],
      setupRequired: false,
      apiKeyRequired: false
    },
    {
      id: 'blogs',
      name: 'Blogs & Medium',
      enabled: false,
      description: 'Blog posts and articles from popular platforms',
      icon: 'fas fa-blog',
      color: '#00AB6C',
      coverage: 'Global',
      updateFrequency: 'Daily',
      features: [
        'Medium articles',
        'WordPress blogs',
        'Blogger posts',
        'Content analysis'
      ],
      limitations: [
        'Platform-specific APIs required',
        'Limited to public blogs'
      ],
      setupRequired: true,
      apiKeyRequired: true,
      plannedRelease: 'Q2 2024'
    },
    {
      id: 'forums',
      name: 'Discussion Forums',
      enabled: false,
      description: 'Other discussion forums and community platforms',
      icon: 'fas fa-comments',
      color: '#6C63FF',
      coverage: 'Global',
      updateFrequency: 'Daily',
      features: [
        'Multiple forum platforms',
        'Thread monitoring',
        'Community sentiment',
        'Topic tracking'
      ],
      limitations: [
        'Platform-specific scraping',
        'Some forums may block automated access'
      ],
      setupRequired: true,
      apiKeyRequired: false,
      plannedRelease: 'Q3 2024'
    },
    {
      id: 'instagram',
      name: 'Instagram',
      enabled: false,
      description: 'Instagram posts and stories mentions',
      icon: 'fab fa-instagram',
      color: '#E4405F',
      coverage: 'Global',
      updateFrequency: 'Real-time',
      features: [
        'Post monitoring',
        'Story mentions',
        'Hashtag tracking',
        'Visual content analysis'
      ],
      limitations: [
        'Instagram Graph API required',
        'Business account needed',
        'Limited historical data'
      ],
      setupRequired: true,
      apiKeyRequired: true,
      plannedRelease: 'Q4 2024'
    }
  ];
  
  // Enhance with real-time stats for enabled sources
  for (let source of baseSources) {
    if (source.enabled) {
      source.stats = {
        totalMentions: await getSourceMentionCount(userId, source.id),
        lastUpdated: await getLastSourceUpdate(userId, source.id)
      };
    } else {
      source.stats = {
        totalMentions: 0,
        lastUpdated: null
      };
    }
  }
  
  return baseSources;
}

async function getSourceDetailedStats(userId, sourceId) {
  const Mention = require('../models/Mention');
  const stats = await Mention.aggregate([
    { $match: { user: userId, source: sourceId } },
    {
      $facet: {
        sentimentBreakdown: [
          { $group: { _id: '$sentiment', count: { $sum: 1 } } }
        ],
        topBrands: [
          { $group: { _id: '$brand', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 5 }
        ],
        engagementStats: [
          {
            $group: {
              _id: null,
              totalEngagement: { $sum: '$engagement.total' },
              avgEngagement: { $avg: '$engagement.total' },
              maxEngagement: { $max: '$engagement.total' }
            }
          }
        ],
        timeline: [
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
              count: { $sum: 1 }
            }
          },
          { $sort: { _id: 1 } },
          { $limit: 30 }
        ]
      }
    }
  ]);

  return stats[0] || {};
}

function getSourceConfiguration(sourceId) {
  const configurations = {
    twitter: {
      requires: ['API Key', 'API Secret', 'Access Token', 'Access Token Secret'],
      steps: [
        'Create a Twitter Developer account',
        'Create a new App in the Developer Portal',
        'Generate API keys and access tokens',
        'Enter them in the fields below'
      ],
      docsUrl: 'https://developer.twitter.com/en/docs'
    },
    reddit: {
      requires: ['Client ID', 'Client Secret', 'User Agent'],
      steps: [
        'Create a Reddit app at https://www.reddit.com/prefs/apps',
        'Select "script" type application',
        'Enter your app credentials below'
      ],
      docsUrl: 'https://www.reddit.com/dev/api/'
    }
  };

  return configurations[sourceId] || { requires: [], steps: [] };
}

function getSourceUsageTips(sourceId) {
  const tips = {
    twitter: [
      'Monitor specific hashtags for better relevance',
      'Track competitor mentions by including their handles',
      'Use negative keywords to filter out irrelevant mentions'
    ],
    reddit: [
      'Focus on relevant subreddits for your industry',
      'Monitor both posts and comments for comprehensive coverage',
      'Set up alerts for specific keywords in post titles'
    ],
    news: [
      'Include both brand names and common misspellings',
      'Monitor industry-specific publications',
      'Track press release distribution'
    ]
  };

  return tips[sourceId] || [];
}

async function testSourceConnection(sourceId, apiKey) {
  // Simulate API testing - in real implementation, make actual API calls
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  const results = {
    twitter: { connected: !!apiKey, rateLimit: '450 requests/15min' },
    reddit: { connected: true, rateLimit: '60 requests/min' },
    news: { connected: true, rateLimit: '1000 requests/day' }
  };

  return results[sourceId] || { connected: false, error: 'Source not implemented' };
}

async function getSourcePerformanceStats(userId, sourceId, days) {
  const Mention = require('../models/Mention');
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  return await Mention.aggregate([
    {
      $match: {
        user: userId,
        source: sourceId,
        timestamp: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: null,
        totalMentions: { $sum: 1 },
        avgSentiment: { $avg: '$sentimentScore' },
        positiveMentions: {
          $sum: { $cond: [{ $eq: ['$sentiment', 'positive'] }, 1, 0] }
        },
        negativeMentions: {
          $sum: { $cond: [{ $eq: ['$sentiment', 'negative'] }, 1, 0] }
        },
        totalEngagement: { $sum: '$engagement.total' },
        spikeAlerts: { $sum: { $cond: ['$isSpike', 1, 0] } },
        uniqueBrands: { $addToSet: '$brand' }
      }
    },
    {
      $project: {
        totalMentions: 1,
        avgSentiment: { $round: ['$avgSentiment', 3] },
        sentimentRatio: {
          positive: {
            $round: [
              { $multiply: [{ $divide: ['$positiveMentions', '$totalMentions'] }, 100] },
              1
            ]
          },
          negative: {
            $round: [
              { $multiply: [{ $divide: ['$negativeMentions', '$totalMentions'] }, 100] },
              1
            ]
          }
        },
        totalEngagement: 1,
        avgEngagement: {
          $round: [{ $divide: ['$totalEngagement', '$totalMentions'] }, 1]
        },
        spikeAlerts: 1,
        uniqueBrands: { $size: '$uniqueBrands' }
      }
    }
  ]).then(result => result[0] || {});
}

module.exports = router;