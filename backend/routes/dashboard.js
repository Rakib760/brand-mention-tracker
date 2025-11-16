const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');

// Get dashboard overview data
router.get('/overview', auth, async (req, res) => {
  try {
    const { period = '7d', brand } = req.query;
    
    // Mock data - replace with a ctual database queries
    const mockData = {
      summary: {
        periodMentions: 1247,
        growthPercentage: 12.5,
        totalMentions: 15420,
        avgSentiment: 0.65
      },
      sentiment: {
        positive: { count: 845, percentage: 68 },
        neutral: { count: 274, percentage: 22 },
        negative: { count: 128, percentage: 10 }
      },
      sources: [
        { source: 'Twitter', count: 567 },
        { source: 'Reddit', count: 342 },
        { source: 'News', count: 198 },
        { source: 'Forums', count: 140 }
      ],
      timeline: generateTimelineData(period),
      engagement: {
        totalEngagement: 28456,
        avgEngagement: 22.8
      },
      spikes: [
        {
          brand: brand || 'Your Brand',
          source: 'Twitter',
          sentiment: 'positive',
          content: 'Great product launch today! Loving the new features...',
          timestamp: new Date(),
          engagement: { total: 245 }
        }
      ]
    };

    res.json({
      success: true,
      message: 'Dashboard data fetched successfully',
      data: mockData
    });

  } catch (error) {
    console.error('Dashboard overview error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard data'
    });
  }
});

// Get brand performance data
router.get('/brands/performance', auth, async (req, res) => {
  try {
    const { period = '7d' } = req.query;
    
    // Mock data - replace with actual database queries
    const mockBrandPerformance = [
      {
        brand: 'Nike',
        totalMentions: 456,
        positiveMentions: 312,
        negativeMentions: 45,
        neutralMentions: 99,
        sentimentDistribution: { positive: 68, negative: 10, neutral: 22 },
        avgSentimentScore: 0.72,
        avgEngagement: 24.5
      },
      {
        brand: 'Adidas',
        totalMentions: 389,
        positiveMentions: 267,
        negativeMentions: 52,
        neutralMentions: 70,
        sentimentDistribution: { positive: 69, negative: 13, neutral: 18 },
        avgSentimentScore: 0.68,
        avgEngagement: 21.3
      },
      {
        brand: 'Puma',
        totalMentions: 234,
        positiveMentions: 156,
        negativeMentions: 34,
        neutralMentions: 44,
        sentimentDistribution: { positive: 67, negative: 15, neutral: 19 },
        avgSentimentScore: 0.65,
        avgEngagement: 18.7
      }
    ];

    res.json({
      success: true,
      message: 'Brand performance data fetched successfully',
      data: mockBrandPerformance
    });

  } catch (error) {
    console.error('Brand performance error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching brand performance data'
    });
  }
});

// Helper function to generate timeline data
function generateTimelineData(period) {
  const data = [];
  const now = new Date();
  let points = 7; // Default for 7 days
  
  if (period === '24h') points = 24;
  if (period === '30d') points = 30;
  if (period === '90d') points = 12; // Monthly points
  if (period === '1y') points = 12; // Monthly points
  
  for (let i = points - 1; i >= 0; i--) {
    const date = new Date(now);
    if (period === '24h') {
      date.setHours(now.getHours() - i);
    } else {
      date.setDate(now.getDate() - i);
    }
    
    data.push({
      _id: date.toISOString(),
      count: Math.floor(Math.random() * 50) + 20,
      positive: Math.floor(Math.random() * 30) + 10,
      negative: Math.floor(Math.random() * 10) + 5
    });
  }
  
  return data;
}

module.exports = router;