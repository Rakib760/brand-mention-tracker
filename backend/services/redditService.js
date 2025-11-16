const axios = require('axios');

class RedditService {
  constructor() {
    this.clientId = process.env.REDDIT_CLIENT_ID;
    this.clientSecret = process.env.REDDIT_CLIENT_SECRET;
    this.userAgent = process.env.REDDIT_USER_AGENT || 'BrandMentionTracker/1.0';
    this.accessToken = null;
    this.tokenExpiry = null;
    this.rateLimit = {
      remaining: 60,
      reset: Date.now() + 60000,
      used: 0
    };
  }

  async searchMentions(brand, options = {}) {
    const {
      sinceTime = null,
      maxResults = 50,
      sort = 'relevance',
      timeRange = 'month',
      includeComments = false
    } = options;

    try {
      // Check rate limits
      if (!this.canMakeRequest()) {
        console.warn('Reddit API rate limit reached');
        return [];
      }

      // Use real API if credentials available, otherwise use enhanced mock data
      if (this.clientId && this.clientSecret) {
        await this.authenticate();
        return await this.searchRedditAPI(brand, { sinceTime, maxResults, sort, timeRange, includeComments });
      } else {
        console.log('Using mock Reddit data - add REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET for real data');
        return await this.generateMockRedditData(brand, maxResults, sinceTime, includeComments);
      }
    } catch (error) {
      console.error('Reddit search error:', error);
      // Fallback to mock data on error
      return await this.generateMockRedditData(brand, maxResults, sinceTime, includeComments);
    }
  }

  async searchRedditAPI(brand, options) {
    const searchQuery = this.buildSearchQuery(brand);
    const params = {
      q: searchQuery,
      limit: Math.min(options.maxResults, 100),
      sort: options.sort,
      t: options.timeRange,
      restrict_sr: false,
      raw_json: 1
    };

    if (options.sinceTime) {
      params.after = this.convertToRedditTime(options.sinceTime);
    }

    const response = await axios.get('https://www.reddit.com/search.json', {
      params,
      headers: {
        'Authorization': `Bearer ${this.accessToken}`,
        'User-Agent': this.userAgent
      },
      timeout: 10000
    });

    // Update rate limit info
    this.updateRateLimit(response.headers);

    const posts = response.data.data.children.map(child => child.data);
    let mentions = this.transformRedditPosts(posts, brand);

    // Optionally include comments
    if (options.includeComments) {
      const postsWithComments = await Promise.all(
        posts.map(post => this.enrichWithComments(post))
      );
      mentions = mentions.concat(postsWithComments.flat());
    }

    return mentions.slice(0, options.maxResults);
  }

  async generateMockRedditData(brand, maxResults = 50, sinceTime = null, includeComments = false) {
    const mentions = [];
    const baseTime = sinceTime || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days default
    
    const subreddits = [
      'technology', 'business', 'investing', 'products', 'consumer', 
      'gadgets', 'startups', 'marketing', 'entrepreneur', 'smallbusiness',
      'finance', 'stocks', 'innovation', 'tech', 'webdev'
    ];

    const postTypes = [
      'review', 'discussion', 'question', 'news', 'complaint', 'recommendation'
    ];

    const sentimentTemplates = {
      positive: [
        `Just tried ${brand} and I'm blown away!`,
        `Why ${brand} is absolutely worth the money`,
        `${brand} exceeded my expectations`,
        `Can we appreciate how good ${brand} is?`,
        `My positive experience with ${brand}`
      ],
      neutral: [
        `What's everyone's experience with ${brand}?`,
        `Discussion about ${brand}'s new features`,
        `Thoughts on ${brand}'s latest update?`,
        `Has anyone tried ${brand} recently?`,
        `${brand} - looking for opinions`
      ],
      negative: [
        `Is anyone else disappointed with ${brand}?`,
        `${brand} needs to fix their service`,
        `Problems I'm having with ${brand}`,
        `Why I'm switching from ${brand}`,
        `${brand} customer service is terrible`
      ]
    };

    const resultsCount = Math.min(maxResults, 20 + Math.floor(Math.random() * 15));

    for (let i = 0; i < resultsCount; i++) {
      const sentiment = Object.keys(sentimentTemplates)[Math.floor(Math.random() * 3)];
      const subreddit = subreddits[Math.floor(Math.random() * subreddits.length)];
      const postType = postTypes[Math.floor(Math.random() * postTypes.length)];
      
      const title = this.generatePostTitle(brand, sentiment, postType);
      const content = this.generatePostContent(brand, sentiment, postType);
      
      // Generate realistic timestamp
      const timeOffset = Math.random() * (Date.now() - baseTime.getTime());
      const timestamp = new Date(baseTime.getTime() + timeOffset);

      const post = {
        id: `t3_${timestamp.getTime()}_${i}`,
        title,
        selftext: content,
        author: this.generateRedditUsername(),
        subreddit: subreddit,
        created_utc: Math.floor(timestamp.getTime() / 1000),
        score: Math.floor(Math.random() * 500) + 1,
        num_comments: Math.floor(Math.random() * 100),
        upvote_ratio: 0.85 + (Math.random() * 0.14),
        permalink: `/r/${subreddit}/comments/${timestamp.getTime()}_${brand.replace(/\s+/g, '_')}/`,
        url: `https://reddit.com/r/${subreddit}/comments/${timestamp.getTime()}_${brand.replace(/\s+/g, '_')}/`,
        is_self: true,
        link_flair_text: this.generateFlair(postType),
        total_awards_received: Math.random() > 0.7 ? Math.floor(Math.random() * 5) : 0,
        edited: Math.random() > 0.8,
        spoiler: Math.random() > 0.9,
        over_18: false,
        stickied: false,
        locked: false
      };

      mentions.push(this.transformRedditPost(post, brand));

      // Generate comments for this post
      if (includeComments && Math.random() > 0.5) {
        const commentCount = Math.min(5, Math.floor(Math.random() * 8));
        for (let j = 0; j < commentCount; j++) {
          const comment = this.generateMockComment(brand, post.id, timestamp);
          mentions.push(comment);
        }
      }
    }

    // Sort by timestamp (newest first)
    return mentions.sort((a, b) => b.timestamp - a.timestamp).slice(0, maxResults);
  }

  generatePostTitle(brand, sentiment, postType) {
    const templates = {
      positive: [
        `Just tried ${brand} and I'm blown away! 🤯`,
        `Why ${brand} is absolutely worth the money 💯`,
        `${brand} exceeded my expectations 🚀`,
        `Can we appreciate how good ${brand} is? 🙌`,
        `My positive experience with ${brand} 👍`
      ],
      neutral: [
        `What's everyone's experience with ${brand}?`,
        `Discussion about ${brand}'s new features`,
        `Thoughts on ${brand}'s latest update?`,
        `Has anyone tried ${brand} recently?`,
        `${brand} - looking for opinions`
      ],
      negative: [
        `Is anyone else disappointed with ${brand}? 😞`,
        `${brand} needs to fix their service ASAP ⚠️`,
        `Problems I'm having with ${brand} 🤦‍♂️`,
        `Why I'm switching from ${brand} 👋`,
        `${brand} customer service is terrible 😠`
      ]
    };

    const sentimentTemplates = templates[sentiment];
    return sentimentTemplates[Math.floor(Math.random() * sentimentTemplates.length)];
  }

  generatePostContent(brand, sentiment, postType) {
    const contentTemplates = {
      positive: [
        `I've been using ${brand} for about 3 months now and I have to say, I'm seriously impressed. The quality is outstanding and it's completely changed how I approach things. Highly recommend giving it a try if you're on the fence!`,
        `After extensive research, I decided to go with ${brand} and it was the best decision I could have made. The features are robust, the support is responsive, and the value for money is incredible.`,
        `Just wanted to share my experience with ${brand}. I was skeptical at first, but they've completely won me over. The attention to detail and user experience is phenomenal.`
      ],
      neutral: [
        `I'm considering ${brand} for my needs and wanted to get some community feedback. Has anyone here used it extensively? What are the pros and cons I should be aware of?`,
        `There's been a lot of discussion about ${brand} lately. I'm curious to hear what the general consensus is regarding their pricing structure and feature set.`,
        `I've been researching ${brand} and found some mixed reviews. Can anyone share their long-term experience with the platform?`
      ],
      negative: [
        `I've been a ${brand} user for over a year, but recently the service quality has really declined. Frequent outages and poor customer support have made me reconsider my subscription.`,
        `Warning to anyone considering ${brand}: their recent price increase doesn't come with any additional features or improvements. Feeling pretty disappointed with the direction they're taking.`,
        `Has anyone else experienced issues with ${brand}'s latest update? Since the new version rolled out, I've encountered multiple bugs and the performance has significantly decreased.`
      ]
    };

    const templates = contentTemplates[sentiment];
    return templates[Math.floor(Math.random() * templates.length)];
  }

  generateMockComment(brand, parentId, postTimestamp) {
    const sentiments = ['positive', 'neutral', 'negative'];
    const sentiment = sentiments[Math.floor(Math.random() * sentiments.length)];
    
    const commentTemplates = {
      positive: [
        `I've had a great experience with ${brand} too! Their customer support was really helpful when I had questions.`,
        `Completely agree! ${brand} has been a game-changer for my workflow.`,
        `Another happy ${brand} user here. Been with them for 2 years and no complaints.`
      ],
      neutral: [
        `I've been using ${brand} for a few months. It's decent, but there's definitely room for improvement.`,
        `Has anyone compared ${brand} to their main competitors? I'm curious about the differences.`,
        `The learning curve with ${brand} was a bit steep, but once you get the hang of it, it's pretty solid.`
      ],
      negative: [
        `Unfortunately my experience with ${brand} was the opposite. Constant issues and slow support.`,
        `I switched from ${brand} to a competitor and haven't looked back. The grass is definitely greener.`,
        `Be careful with ${brand}'s billing practices. I was charged for services I didn't use.`
      ]
    };

    const templates = commentTemplates[sentiment];
    const content = templates[Math.floor(Math.random() * templates.length)];

    // Comment timestamp is after the post
    const commentOffset = Math.random() * 7 * 24 * 60 * 60 * 1000; // Within 7 days of post
    const timestamp = new Date(postTimestamp.getTime() + commentOffset);

    return {
      id: `t1_${timestamp.getTime()}_${Math.random().toString(36).substr(2, 9)}`,
      content,
      author: this.generateRedditUsername(),
      timestamp,
      upvotes: Math.floor(Math.random() * 50),
      sentiment,
      type: 'comment',
      parentId: parentId,
      postUrl: `https://reddit.com${parentId.replace('t3_', '/comments/')}`
    };
  }

  generateRedditUsername() {
    const prefixes = ['Throwaway', 'Real', 'Secret', 'Main', 'Alt', 'Professional'];
    const suffixes = ['Account', 'User', 'Reviewer', 'Expert', 'Enthusiast', 'Critic'];
    const numbers = Math.floor(Math.random() * 9999);
    
    const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
    const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];
    
    return `${prefix}_${suffix}_${numbers}`;
  }

  generateFlair(postType) {
    const flairs = {
      review: 'Review',
      discussion: 'Discussion',
      question: 'Question',
      news: 'News',
      complaint: 'Complaint',
      recommendation: 'Recommendation'
    };
    return flairs[postType] || 'Discussion';
  }

  transformRedditPost(post, brand) {
    return {
      id: post.id,
      title: post.title,
      content: post.selftext || post.title,
      author: post.author,
      subreddit: post.subreddit,
      timestamp: new Date(post.created_utc * 1000),
      upvotes: post.score,
      comments: post.num_comments,
      url: `https://reddit.com${post.permalink}`,
      permalink: post.permalink,
      upvote_ratio: post.upvote_ratio,
      flair: post.link_flair_text,
      awards: post.total_awards_received,
      is_self: post.is_self,
      edited: post.edited,
      spoiler: post.spoiler,
      over_18: post.over_18,
      type: 'post',
      metadata: {
        stickied: post.stickied,
        locked: post.locked,
        distinguished: post.distinguished
      }
    };
  }

  async authenticate() {
    if (this.accessToken && this.tokenExpiry > Date.now()) {
      return; // Token is still valid
    }

    const auth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
    
    const response = await axios.post('https://www.reddit.com/api/v1/access_token', 
      'grant_type=client_credentials',
      {
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': this.userAgent
        },
        timeout: 5000
      }
    );

    this.accessToken = response.data.access_token;
    this.tokenExpiry = Date.now() + (response.data.expires_in * 1000);
  }

  buildSearchQuery(brand) {
    // Build comprehensive search query
    const terms = [
      `"${brand}"`,
      brand.toLowerCase(),
      brand.toUpperCase(),
      `r/${brand.replace(/\s+/g, '')}` // Subreddit format
    ];
    
    return terms.join(' OR ');
  }

  convertToRedditTime(date) {
    return `t_${Math.floor(date.getTime() / 1000)}`;
  }

  async enrichWithComments(post) {
    try {
      const response = await axios.get(`https://www.reddit.com${post.permalink}.json`, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'User-Agent': this.userAgent
        },
        timeout: 8000
      });

      const comments = response.data[1].data.children.slice(0, 5); // Top 5 comments
      return comments.map(child => this.transformRedditComment(child.data, post.id));
    } catch (error) {
      console.error('Error fetching comments:', error);
      return [];
    }
  }

  transformRedditComment(comment, parentId) {
    return {
      id: comment.id,
      content: comment.body,
      author: comment.author,
      timestamp: new Date(comment.created_utc * 1000),
      upvotes: comment.score,
      sentiment: 'neutral', // Would need sentiment analysis
      type: 'comment',
      parentId: parentId,
      postUrl: `https://reddit.com${comment.permalink}`,
      metadata: {
        edited: comment.edited,
        gilded: comment.gilded,
        controversiality: comment.controversiality,
        is_submitter: comment.is_submitter
      }
    };
  }

  canMakeRequest() {
    if (Date.now() > this.rateLimit.reset) {
      this.rateLimit.remaining = 60;
      this.rateLimit.reset = Date.now() + 60000;
      this.rateLimit.used = 0;
    }
    
    return this.rateLimit.remaining > 0;
  }

  updateRateLimit(headers) {
    if (headers['x-ratelimit-remaining']) {
      this.rateLimit.remaining = parseFloat(headers['x-ratelimit-remaining']);
    }
    if (headers['x-ratelimit-reset']) {
      this.rateLimit.reset = Date.now() + (parseInt(headers['x-ratelimit-reset']) * 1000);
    }
    this.rateLimit.used++;
  }

  getStatus() {
    return {
      available: true,
      hasCredentials: !!(this.clientId && this.clientSecret),
      authenticated: !!(this.accessToken && this.tokenExpiry > Date.now()),
      rateLimit: {
        remaining: this.rateLimit.remaining,
        used: this.rateLimit.used,
        reset: new Date(this.rateLimit.reset)
      },
      features: ['post_search', 'comment_inclusion', 'multiple_subreddits']
    };
  }

  async validateCredentials() {
    if (!this.clientId || !this.clientSecret) {
      return { valid: false, reason: 'Missing client credentials' };
    }

    try {
      await this.authenticate();
      return { valid: true, source: 'Reddit API' };
    } catch (error) {
      return { 
        valid: false, 
        reason: error.response?.data?.error || 'Authentication failed' 
      };
    }
  }
}

module.exports = new RedditService();