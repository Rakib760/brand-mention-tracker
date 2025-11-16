const axios = require('axios');

class TwitterService {
  constructor() {
    this.bearerToken = process.env.TWITTER_BEARER_TOKEN;
    this.baseURL = 'https://api.twitter.com/2';
    this.rateLimit = {
      remaining: 300,
      reset: Date.now() + 900000, // 15 minutes
      used: 0
    };
    this.userAgent = 'BrandMentionTracker/2.0';
  }

  async searchMentions(brand, options = {}) {
    const {
      sinceTime = null,
      maxResults = 50,
      sinceId = null,
      includeRetweets = false,
      includeReplies = true,
      language = 'en'
    } = options;

    try {
      // Check rate limits
      if (!this.canMakeRequest()) {
        console.warn('Twitter API rate limit reached');
        return [];
      }

      // Use real API if credentials available, otherwise use enhanced mock data
      if (this.bearerToken) {
        return await this.searchTwitterAPI(brand, { sinceTime, maxResults, sinceId, includeRetweets, includeReplies, language });
      } else {
        console.log('Using mock Twitter data - add TWITTER_BEARER_TOKEN for real data');
        return await this.generateMockTweets(brand, maxResults, sinceTime);
      }
    } catch (error) {
      console.error('Twitter search error:', error);
      // Fallback to mock data on error
      return await this.generateMockTweets(brand, maxResults, sinceTime);
    }
  }

  async searchTwitterAPI(brand, options) {
    const query = this.buildSearchQuery(brand, options);
    const params = {
      query,
      max_results: Math.min(options.maxResults, 100),
      'tweet.fields': 'created_at,author_id,public_metrics,context_annotations,entities,lang,conversation_id,referenced_tweets',
      'user.fields': 'name,username,verified',
      'expansions': 'author_id',
      sort_order: 'recency'
    };

    if (options.sinceTime) {
      params.start_time = options.sinceTime.toISOString();
    }

    if (options.sinceId) {
      params.since_id = options.sinceId;
    }

    const response = await axios.get(`${this.baseURL}/tweets/search/recent`, {
      params,
      headers: {
        'Authorization': `Bearer ${this.bearerToken}`,
        'User-Agent': this.userAgent
      },
      timeout: 15000
    });

    // Update rate limit info
    this.updateRateLimit(response.headers);

    return this.transformTwitterResponse(response.data, brand);
  }

  async generateMockTweets(brand, maxResults = 50, sinceTime = null) {
    const tweets = [];
    const baseTime = sinceTime || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days default
    
    const hashtags = [
      `#${brand.replace(/\s+/g, '')}`, `#${brand}`, '#tech', '#review', '#customer', 
      '#business', '#innovation', '#product', '#service', '#experience'
    ];

    const sentiments = ['positive', 'neutral', 'negative'];
    const sentimentTemplates = {
      positive: [
        `Just tried ${brand} and I'm absolutely loving it! 😍`,
        `${brand} never disappoints! Another amazing product. 🙌`,
        `Shoutout to ${brand} for their incredible service! ⭐⭐⭐⭐⭐`,
        `I'm blown away by ${brand}'s quality. Worth every penny! 💯`,
        `${brand} is a game-changer! Highly recommend. 🚀`
      ],
      neutral: [
        `Currently using ${brand}. Any tips or suggestions?`,
        `What's everyone's experience with ${brand}? Considering them.`,
        `Just saw ${brand}'s latest announcement. Interesting developments.`,
        `Researching ${brand} for my business. Any insights?`,
        `Following ${brand} for updates on their new features.`
      ],
      negative: [
        `Really disappointed with ${brand}'s customer service. 😞`,
        `${brand} needs to step up their game. Not impressed. 👎`,
        `Having major issues with ${brand}. Very frustrating! 😠`,
        `Warning: ${brand} has serious quality control problems. ⚠️`,
        `Regretting my purchase from ${brand}. Save your money. 💸`
      ]
    };

    const usernames = [
      'TechEnthusiast', 'StartupFounder', 'ProductReviewer', 'BusinessOwner',
      'DigitalNomad', 'InnovationLead', 'TechInvestor', 'ProductManager',
      'CustomerAdvocate', 'IndustryExpert', 'TechAnalyst', 'BusinessConsultant'
    ];

    const resultsCount = Math.min(maxResults, 25 + Math.floor(Math.random() * 10));

    for (let i = 0; i < resultsCount; i++) {
      const sentiment = sentiments[Math.floor(Math.random() * sentiments.length)];
      const username = usernames[Math.floor(Math.random() * usernames.length)];
      const hashtag = hashtags[Math.floor(Math.random() * hashtags.length)];
      
      const templates = sentimentTemplates[sentiment];
      const baseText = templates[Math.floor(Math.random() * templates.length)];
      
      // Add hashtag with 70% probability
      const text = Math.random() > 0.3 ? `${baseText} ${hashtag}` : baseText;
      
      // Generate realistic timestamp
      const timeOffset = Math.random() * (Date.now() - baseTime.getTime());
      const timestamp = new Date(baseTime.getTime() + timeOffset);

      // Generate realistic engagement metrics based on sentiment
      const baseLikes = sentiment === 'positive' ? 20 : sentiment === 'negative' ? 15 : 10;
      const baseRetweets = sentiment === 'positive' ? 8 : sentiment === 'negative' ? 6 : 4;
      const baseReplies = sentiment === 'negative' ? 12 : sentiment === 'positive' ? 8 : 5;

      const tweet = {
        id: `${Math.random().toString(36).substr(2, 10)}${timestamp.getTime()}`,
        text,
        author_id: `${Math.random().toString(36).substr(2, 8)}`,
        created_at: timestamp.toISOString(),
        public_metrics: {
          retweet_count: Math.floor(baseRetweets * (0.5 + Math.random())),
          reply_count: Math.floor(baseReplies * (0.5 + Math.random())),
          like_count: Math.floor(baseLikes * (0.5 + Math.random())),
          quote_count: Math.floor(Math.random() * 5)
        },
        possibly_sensitive: false,
        lang: 'en',
        context_annotations: this.generateContextAnnotations(brand),
        entities: {
          hashtags: [{ tag: hashtag.replace('#', '') }],
          mentions: Math.random() > 0.8 ? [{ username: brand.replace(/\s+/g, '') }] : []
        },
        referenced_tweets: Math.random() > 0.7 ? [{
          type: 'replied_to',
          id: `parent_${timestamp.getTime() - 1000}`
        }] : undefined
      };

      tweets.push(this.transformTweet(tweet, username, brand));
    }

    // Sort by timestamp (newest first)
    return tweets.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, maxResults);
  }

  transformTweet(tweet, username, brand) {
    const isReply = tweet.referenced_tweets?.some(t => t.type === 'replied_to');
    const isRetweet = tweet.referenced_tweets?.some(t => t.type === 'retweeted');

    return {
      id: tweet.id,
      text: tweet.text,
      author: username,
      author_id: tweet.author_id,
      username: username.toLowerCase(),
      timestamp: new Date(tweet.created_at),
      likes: tweet.public_metrics.like_count,
      retweets: tweet.public_metrics.retweet_count,
      replies: tweet.public_metrics.reply_count,
      quotes: tweet.public_metrics.quote_count,
      url: `https://twitter.com/${username.toLowerCase()}/status/${tweet.id}`,
      language: tweet.lang,
      is_reply: isReply,
      is_retweet: isRetweet,
      sensitive: tweet.possibly_sensitive,
      hashtags: tweet.entities?.hashtags?.map(h => h.tag) || [],
      mentions: tweet.entities?.mentions?.map(m => m.username) || [],
      context: tweet.context_annotations,
      type: isRetweet ? 'retweet' : isReply ? 'reply' : 'tweet',
      engagement: {
        total: tweet.public_metrics.like_count + tweet.public_metrics.retweet_count + tweet.public_metrics.reply_count,
        rate: this.calculateEngagementRate(tweet.public_metrics)
      },
      metadata: {
        collected_at: new Date(),
        brand_mentioned: brand,
        sentiment_hint: this.detectSentimentHint(tweet.text)
      }
    };
  }

  transformTwitterResponse(response, brand) {
    if (!response.data) return [];

    const users = response.includes?.users || [];
    const userMap = new Map(users.map(user => [user.id, user]));

    return response.data.map(tweet => {
      const user = userMap.get(tweet.author_id);
      const username = user?.username || 'unknown';
      const displayName = user?.name || username;

      return this.transformTweet(tweet, displayName, brand);
    });
  }

  buildSearchQuery(brand, options) {
    const searchTerms = [
      `"${brand}"`,
      `@${brand.replace(/\s+/g, '')}`,
      `#${brand.replace(/\s+/g, '')}`,
      brand.toLowerCase(),
      brand.toUpperCase()
    ];

    let query = `(${searchTerms.join(' OR ')})`;

    // Exclude retweets if specified
    if (!options.includeRetweets) {
      query += ' -is:retweet';
    }

    // Exclude replies if specified
    if (!options.includeReplies) {
      query += ' -is:reply';
    }

    // Language filter
    if (options.language) {
      query += ` lang:${options.language}`;
    }

    return query;
  }

  generateContextAnnotations(brand) {
    const domains = [
      { id: '123', name: 'Brand Mentions', description: 'Brand monitoring and mentions' },
      { id: '124', name: 'Customer Feedback', description: 'Customer reviews and feedback' },
      { id: '125', name: 'Product Discussion', description: 'Product reviews and discussions' }
    ];

    const entities = [
      { id: '456', name: brand, description: `Mentions of ${brand}` },
      { id: '457', name: 'Customer Service', description: 'Customer service discussions' },
      { id: '458', name: 'Product Quality', description: 'Product quality discussions' }
    ];

    return domains.map((domain, index) => ({
      domain: domain,
      entity: entities[index] || entities[0]
    })).slice(0, 2);
  }

  calculateEngagementRate(metrics) {
    const total = metrics.like_count + metrics.retweet_count + metrics.reply_count;
    return total > 0 ? (total / (metrics.like_count + 1)) * 100 : 0;
  }

  detectSentimentHint(text) {
    const positiveWords = ['love', 'amazing', 'great', 'awesome', 'excellent', 'perfect', 'best', 'recommend'];
    const negativeWords = ['hate', 'terrible', 'awful', 'disappointed', 'bad', 'worst', 'avoid', 'warning'];
    
    const lowerText = text.toLowerCase();
    
    if (positiveWords.some(word => lowerText.includes(word))) return 'positive';
    if (negativeWords.some(word => lowerText.includes(word))) return 'negative';
    return 'neutral';
  }

  canMakeRequest() {
    if (Date.now() > this.rateLimit.reset) {
      this.rateLimit.remaining = 300;
      this.rateLimit.reset = Date.now() + 900000;
      this.rateLimit.used = 0;
    }
    
    return this.rateLimit.remaining > 0;
  }

  updateRateLimit(headers) {
    if (headers['x-rate-limit-remaining']) {
      this.rateLimit.remaining = parseInt(headers['x-rate-limit-remaining']);
    }
    if (headers['x-rate-limit-reset']) {
      this.rateLimit.reset = parseInt(headers['x-rate-limit-reset']) * 1000;
    }
    this.rateLimit.used++;
  }

  // Get user timeline (additional feature)
  async getUserTimeline(username, options = {}) {
    try {
      if (!this.bearerToken) {
        return await this.generateMockUserTimeline(username, options);
      }

      const params = {
        max_results: Math.min(options.maxResults || 20, 100),
        'tweet.fields': 'created_at,public_metrics,context_annotations',
        'user.fields': 'name,username,verified,public_metrics'
      };

      const response = await axios.get(`${this.baseURL}/users/by/username/${username}`, {
        params: { 'user.fields': 'id' },
        headers: {
          'Authorization': `Bearer ${this.bearerToken}`,
          'User-Agent': this.userAgent
        }
      });

      const userId = response.data.data.id;
      const timelineResponse = await axios.get(`${this.baseURL}/users/${userId}/tweets`, {
        params,
        headers: {
          'Authorization': `Bearer ${this.bearerToken}`,
          'User-Agent': this.userAgent
        }
      });

      return this.transformTwitterResponse(timelineResponse.data, 'user');
    } catch (error) {
      console.error('User timeline error:', error);
      return await this.generateMockUserTimeline(username, options);
    }
  }

  async generateMockUserTimeline(username, options) {
    // Generate mock user timeline data
    const tweets = [];
    const count = options.maxResults || 10;
    
    for (let i = 0; i < count; i++) {
      const timestamp = new Date(Date.now() - i * 3600000); // Hourly tweets
      tweets.push({
        id: `user_${username}_${timestamp.getTime()}`,
        text: `Mock tweet from ${username} at ${timestamp.toISOString()}`,
        author: username,
        timestamp,
        likes: Math.floor(Math.random() * 50),
        retweets: Math.floor(Math.random() * 20),
        url: `https://twitter.com/${username}/status/user_${timestamp.getTime()}`
      });
    }
    
    return tweets;
  }

  getStatus() {
    return {
      available: true,
      hasBearerToken: !!this.bearerToken,
      rateLimit: {
        remaining: this.rateLimit.remaining,
        used: this.rateLimit.used,
        reset: new Date(this.rateLimit.reset)
      },
      features: [
        'recent_search',
        'user_timeline',
        'engagement_metrics',
        'context_annotations',
        'advanced_filtering'
      ]
    };
  }

  async validateCredentials() {
    if (!this.bearerToken) {
      return { valid: false, reason: 'No bearer token configured' };
    }

    try {
      const response = await axios.get(`${this.baseURL}/users/me`, {
        headers: {
          'Authorization': `Bearer ${this.bearerToken}`,
          'User-Agent': this.userAgent
        },
        timeout: 5000
      });

      return { 
        valid: true, 
        source: 'Twitter API v2',
        user: response.data.data
      };
    } catch (error) {
      return { 
        valid: false, 
        reason: error.response?.data?.title || 'Bearer token validation failed' 
      };
    }
  }
}

module.exports = new TwitterService();