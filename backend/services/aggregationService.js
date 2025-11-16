const Mention = require('../models/Mention');
const twitterService = require('./twitterService');
const redditService = require('./redditService');
const newsService = require('./newsService');
const sentimentAnalyzer = require('./sentimentAnalyzer');

class AggregationService {
  constructor() {
    this.sources = {
      twitter: twitterService,
      reddit: redditService,
      news: newsService,
    };
    this.collectionStats = new Map();
  }

  async collectMentions(userId, brands, options = {}) {
    const {
      sources = Object.keys(this.sources),
      forceRefresh = false,
      maxMentionsPerBrand = 100
    } = options;

    const collectionStartTime = Date.now();
    const allMentions = [];
    const collectionResults = {
      totalProcessed: 0,
      newMentions: 0,
      duplicates: 0,
      errors: 0,
      brandsProcessed: [],
      sourcesProcessed: [],
      duration: 0
    };

    try {
      // Get last collection time to avoid duplicates
      const lastCollectionTime = await this.getLastCollectionTime(userId);
      const sinceTime = forceRefresh ? null : lastCollectionTime;

      for (const brand of brands) {
        const brandResults = {
          brand,
          total: 0,
          new: 0,
          duplicates: 0,
          errors: 0,
          sources: {}
        };

        for (const sourceName of sources) {
          if (!this.sources[sourceName]) {
            console.warn(`Source ${sourceName} not available`);
            continue;
          }

          try {
            const sourceResults = await this.collectFromSource(
              userId,
              brand,
              sourceName,
              sinceTime,
              maxMentionsPerBrand
            );

            brandResults.total += sourceResults.total;
            brandResults.new += sourceResults.new;
            brandResults.duplicates += sourceResults.duplicates;
            brandResults.sources[sourceName] = sourceResults;

            allMentions.push(...sourceResults.mentions);
          } catch (error) {
            console.error(`Error collecting ${sourceName} mentions for ${brand}:`, error);
            brandResults.errors++;
            collectionResults.errors++;
          }
        }

        collectionResults.brandsProcessed.push(brandResults);
        collectionResults.totalProcessed += brandResults.total;
        collectionResults.newMentions += brandResults.new;
        collectionResults.duplicates += brandResults.duplicates;
      }

      // Save new mentions to database
      if (allMentions.length > 0) {
        const savedMentions = await this.saveMentions(allMentions);
        collectionResults.savedMentions = savedMentions.length;
      }

      // Update collection stats
      collectionResults.duration = Date.now() - collectionStartTime;
      this.updateCollectionStats(userId, collectionResults);

      // Check for spikes after collection
      await this.checkAllBrandsForSpikes(userId, brands);

      return collectionResults;

    } catch (error) {
      console.error('Collection process failed:', error);
      collectionResults.errors++;
      collectionResults.duration = Date.now() - collectionStartTime;
      throw error;
    }
  }

  async collectFromSource(userId, brand, sourceName, sinceTime, maxMentions) {
    const sourceResults = {
      source: sourceName,
      brand,
      total: 0,
      new: 0,
      duplicates: 0,
      mentions: []
    };

    try {
      const service = this.sources[sourceName];
      const rawMentions = await service.searchMentions(brand, { sinceTime, maxResults: maxMentions });

      sourceResults.total = rawMentions.length;

      for (const mentionData of rawMentions) {
        try {
          // Check for duplicates
          const isDuplicate = await this.isDuplicateMention(userId, brand, sourceName, mentionData);
          if (isDuplicate) {
            sourceResults.duplicates++;
            continue;
          }

          // Analyze sentiment and extract topics
          const content = this.extractContent(mentionData, sourceName);
          const analysis = sentimentAnalyzer.analyze(content);
          const topics = sentimentAnalyzer.extractTopics(content);

          // Create mention object
          const mention = new Mention({
            user: userId,
            brand,
            content,
            source: sourceName,
            sourceUrl: mentionData.url || mentionData.permalink,
            author: this.extractAuthor(mentionData, sourceName),
            sentiment: analysis.label,
            sentimentScore: analysis.score,
            confidence: analysis.confidence || 0.8,
            topics,
            engagement: this.formatEngagement(mentionData, sourceName),
            timestamp: mentionData.timestamp || mentionData.created_at || new Date(),
            language: mentionData.language || 'en',
            metadata: this.extractMetadata(mentionData, sourceName)
          });

          sourceResults.mentions.push(mention);
          sourceResults.new++;

        } catch (error) {
          console.error(`Error processing mention from ${sourceName}:`, error);
          sourceResults.errors = (sourceResults.errors || 0) + 1;
        }
      }

    } catch (error) {
      console.error(`Error collecting from ${sourceName} for ${brand}:`, error);
      throw error;
    }

    return sourceResults;
  }

  async saveMentions(mentions) {
    try {
      // Use bulk write for better performance
      const operations = mentions.map(mention => ({
        insertOne: {
          document: mention.toObject()
        }
      }));

      const result = await Mention.bulkWrite(operations, { ordered: false });
      return mentions; // Return the saved mentions

    } catch (error) {
      // If bulk write fails, try individual saves
      console.warn('Bulk write failed, falling back to individual saves:', error);
      
      const savedMentions = [];
      for (const mention of mentions) {
        try {
          const saved = await mention.save();
          savedMentions.push(saved);
        } catch (saveError) {
          console.error('Failed to save mention:', saveError);
        }
      }
      
      return savedMentions;
    }
  }

  async isDuplicateMention(userId, brand, sourceName, mentionData) {
    // Check by source URL if available
    if (mentionData.url) {
      const existing = await Mention.findOne({
        user: userId,
        brand,
        source: sourceName,
        sourceUrl: mentionData.url
      });
      return !!existing;
    }

    // Check by content hash as fallback
    const content = this.extractContent(mentionData, sourceName);
    const contentHash = this.generateContentHash(content);
    
    const existing = await Mention.findOne({
      user: userId,
      brand,
      source: sourceName,
      'metadata.contentHash': contentHash
    });

    return !!existing;
  }

  async checkAllBrandsForSpikes(userId, brands, timeWindowHours = 24) {
    const spikeAlerts = [];

    for (const brand of brands) {
      try {
        const isSpike = await this.checkForSpikes(userId, brand, timeWindowHours);
        if (isSpike) {
          spikeAlerts.push({
            brand,
            timestamp: new Date(),
            severity: 'high'
          });

          // Update existing mentions to mark as spike
          await this.markRecentMentionsAsSpike(userId, brand, timeWindowHours);
        }
      } catch (error) {
        console.error(`Error checking spikes for ${brand}:`, error);
      }
    }

    return spikeAlerts;
  }

  async checkForSpikes(userId, brand, timeWindowHours = 24) {
    const timeWindow = new Date(Date.now() - timeWindowHours * 60 * 60 * 1000);
    
    const recentMentions = await Mention.aggregate([
      {
        $match: {
          user: userId,
          brand,
          timestamp: { $gte: timeWindow }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d %H:00:00",
              date: "$timestamp"
            }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    if (recentMentions.length < 2) {
      return false;
    }

    // Calculate moving average and detect anomalies
    const counts = recentMentions.map(item => item.count);
    const currentCount = counts[counts.length - 1];
    const previousAverage = counts.slice(0, -1).reduce((a, b) => a + b, 0) / (counts.length - 1);

    // Spike if current count is 2.5x the average and at least 5 mentions
    return currentCount > 5 && currentCount > previousAverage * 2.5;
  }

  async markRecentMentionsAsSpike(userId, brand, timeWindowHours) {
    const timeWindow = new Date(Date.now() - timeWindowHours * 60 * 60 * 1000);
    
    await Mention.updateMany(
      {
        user: userId,
        brand,
        timestamp: { $gte: timeWindow },
        isSpike: { $ne: true }
      },
      {
        $set: { isSpike: true }
      }
    );
  }

  // Helper methods
  extractContent(mentionData, sourceName) {
    const contentMap = {
      twitter: mentionData.text,
      reddit: mentionData.body || mentionData.title,
      news: mentionData.content || mentionData.title,
    };
    
    return contentMap[sourceName] || mentionData.content || mentionData.text || mentionData.title || '';
  }

  extractAuthor(mentionData, sourceName) {
    const authorMap = {
      twitter: mentionData.author?.username || mentionData.author?.name,
      reddit: mentionData.author,
      news: mentionData.author || mentionData.source?.name,
    };
    
    return authorMap[sourceName] || mentionData.author || 'Unknown';
  }

  formatEngagement(mentionData, sourceName) {
    const engagementMap = {
      twitter: {
        likes: mentionData.like_count || mentionData.public_metrics?.like_count || 0,
        shares: mentionData.retweet_count || mentionData.public_metrics?.retweet_count || 0,
        comments: mentionData.reply_count || mentionData.public_metrics?.reply_count || 0,
        views: mentionData.impression_count || mentionData.public_metrics?.impression_count || 0
      },
      reddit: {
        likes: mentionData.ups || mentionData.score || 0,
        shares: mentionData.num_crossposts || 0,
        comments: mentionData.num_comments || 0,
        views: mentionData.view_count || 0
      },
      news: {
        likes: 0,
        shares: mentionData.shares || 0,
        comments: mentionData.comments || 0,
        views: mentionData.views || 0
      }
    };

    return engagementMap[sourceName] || {
      likes: mentionData.likes || mentionData.upvotes || 0,
      shares: mentionData.shares || mentionData.retweets || 0,
      comments: mentionData.comments || 0,
      views: 0
    };
  }

  extractMetadata(mentionData, sourceName) {
    const metadata = {
      sourceId: mentionData.id || mentionData._id,
      collectedAt: new Date(),
      contentHash: this.generateContentHash(this.extractContent(mentionData, sourceName))
    };

    // Source-specific metadata
    if (sourceName === 'twitter') {
      metadata.conversationId = mentionData.conversation_id;
      metadata.isRetweet = mentionData.referenced_tweets?.some(t => t.type === 'retweeted');
    } else if (sourceName === 'reddit') {
      metadata.subreddit = mentionData.subreddit;
      metadata.isSelfPost = mentionData.is_self;
    } else if (sourceName === 'news') {
      metadata.publisher = mentionData.source?.name;
      metadata.urlToImage = mentionData.urlToImage;
    }

    return metadata;
  }

  generateContentHash(content) {
    // Simple hash function for content deduplication
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString(36);
  }

  async getLastCollectionTime(userId) {
    const lastMention = await Mention.findOne({ user: userId })
      .sort({ timestamp: -1 })
      .select('timestamp');
    
    return lastMention ? lastMention.timestamp : new Date(Date.now() - 24 * 60 * 60 * 1000);
  }

  updateCollectionStats(userId, results) {
    const userStats = this.collectionStats.get(userId) || {
      totalCollections: 0,
      totalMentionsCollected: 0,
      lastCollection: null,
      averageDuration: 0
    };

    userStats.totalCollections++;
    userStats.totalMentionsCollected += results.newMentions;
    userStats.lastCollection = new Date();
    userStats.averageDuration = (
      (userStats.averageDuration * (userStats.totalCollections - 1) + results.duration) / 
      userStats.totalCollections
    );

    this.collectionStats.set(userId, userStats);
  }

  getCollectionStats(userId) {
    return this.collectionStats.get(userId) || {
      totalCollections: 0,
      totalMentionsCollected: 0,
      lastCollection: null,
      averageDuration: 0
    };
  }

  // Cleanup old mentions (for maintenance)
  async cleanupOldMentions(daysOld = 90) {
    const cutoffDate = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);
    
    const result = await Mention.deleteMany({
      timestamp: { $lt: cutoffDate }
    });

    return {
      deletedCount: result.deletedCount,
      cutoffDate
    };
  }
}

module.exports = new AggregationService();