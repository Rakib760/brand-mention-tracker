const Sentiment = require('sentiment');
const natural = require('natural');
const { WordTokenizer, PorterStemmer } = natural;
const compromise = require('compromise'); // For better NLP

const sentiment = new Sentiment();
const tokenizer = new WordTokenizer();

class SentimentAnalyzer {
  constructor() {
    this.sentiment = new Sentiment();
    this.tokenizer = new WordTokenizer();
    this.stemmer = PorterStemmer;
    
    // Custom sentiment dictionary for brand/product context
    this.customDictionary = {
      // Positive brand-related terms
      'innovative': 3,
      'premium': 2,
      'reliable': 2,
      'game-changer': 4,
      'outstanding': 3,
      'excellent': 3,
      'superb': 3,
      'exceptional': 3,
      'revolutionary': 4,
      'breakthrough': 3,
      'cutting-edge': 3,
      'state-of-the-art': 3,
      'user-friendly': 2,
      'intuitive': 2,
      'seamless': 2,
      'efficient': 2,
      
      // Negative brand-related terms
      'overpriced': -3,
      'buggy': -3,
      'glitchy': -3,
      'unreliable': -3,
      'disappointing': -3,
      'terrible': -4,
      'awful': -4,
      'horrible': -4,
      'useless': -4,
      'worthless': -4,
      'scam': -5,
      'fraud': -5,
      'rip-off': -4,
      'junk': -4,
      'garbage': -4,
      
      // Industry-specific positive terms
      'responsive': 2,
      'scalable': 2,
      'robust': 2,
      'secure': 2,
      'fast': 1,
      'quick': 1,
      'smooth': 1,
      
      // Industry-specific negative terms
      'slow': -2,
      'laggy': -3,
      'crashes': -4,
      'freezes': -3,
      'outdated': -2,
      'complicated': -2,
      'confusing': -2
    };

    // Brand-specific adjustments
    this.brandContexts = new Map();
    
    // Common stop words for topic extraction
    this.stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 
      'of', 'with', 'by', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 
      'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 
      'could', 'should', 'may', 'might', 'must', 'can', 'this', 'that', 
      'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me',
      'him', 'her', 'us', 'them', 'my', 'your', 'his', 'its', 'our', 'their'
    ]);

    // Initialize with custom dictionary
    this.sentiment = new Sentiment();
    const originalAnalyze = this.sentiment.analyze.bind(this.sentiment);
    this.sentiment.analyze = (text, opts) => {
      const options = { ...opts, extras: this.customDictionary };
      return originalAnalyze(text, options);
    };
  }

  analyze(text, options = {}) {
    const {
      language = 'en',
      includeDetails = true,
      confidenceThreshold = 0.6
    } = options;

    try {
      // Pre-process text
      const processedText = this.preprocessText(text);
      
      // Analyze sentiment
      const result = this.sentiment.analyze(processedText);
      
      // Enhanced sentiment classification with confidence scoring
      const { label, confidence } = this.classifySentiment(result);
      
      // Apply brand context if provided
      const adjustedResult = options.brand ? 
        this.applyBrandContext(result, options.brand) : result;

      // Calculate emotion intensity
      const intensity = this.calculateEmotionIntensity(result);

      const analysis = {
        label,
        score: adjustedResult.score,
        comparative: adjustedResult.comparative,
        confidence,
        intensity,
        tokens: adjustedResult.tokens.length,
        positive: adjustedResult.positive,
        negative: adjustedResult.negative,
        calculation: includeDetails ? adjustedResult.calculation : undefined
      };

      // Add warning if confidence is low
      if (confidence < confidenceThreshold) {
        analysis.warning = 'Low confidence in sentiment analysis';
        analysis.suggestions = this.getAnalysisSuggestions(text);
      }

      return analysis;

    } catch (error) {
      console.error('Sentiment analysis error:', error);
      // Return neutral sentiment as fallback
      return {
        label: 'neutral',
        score: 0,
        comparative: 0,
        confidence: 0.1,
        intensity: 'low',
        tokens: 0,
        positive: [],
        negative: [],
        error: 'Analysis failed'
      };
    }
  }

  classifySentiment(result) {
    const rawScore = result.score;
    const tokenCount = result.tokens.length;
    
    // Calculate normalized score
    const normalizedScore = tokenCount > 0 ? rawScore / Math.sqrt(tokenCount) : 0;
    
    // Determine sentiment label with confidence
    let label, confidence;

    if (normalizedScore > 0.3) {
      label = 'positive';
      confidence = this.calculateConfidence(normalizedScore, result.positive.length, result.negative.length);
    } else if (normalizedScore < -0.3) {
      label = 'negative';
      confidence = this.calculateConfidence(Math.abs(normalizedScore), result.negative.length, result.positive.length);
    } else {
      label = 'neutral';
      confidence = this.calculateNeutralConfidence(normalizedScore, result.positive.length, result.negative.length);
    }

    return { label, confidence };
  }

  calculateConfidence(score, matchingWords, opposingWords) {
    const baseConfidence = Math.min(1, score * 2); // Scale score to 0-1
    const wordRatio = matchingWords / (matchingWords + opposingWords + 1);
    return (baseConfidence * 0.7) + (wordRatio * 0.3);
  }

  calculateNeutralConfidence(score, positiveWords, negativeWords) {
    const neutrality = 1 - Math.abs(score);
    const balance = 1 - (Math.abs(positiveWords - negativeWords) / (positiveWords + negativeWords + 1));
    return (neutrality * 0.6) + (balance * 0.4);
  }

  calculateEmotionIntensity(result) {
    const absoluteScore = Math.abs(result.score);
    const tokenCount = result.tokens.length;
    
    if (tokenCount === 0) return 'neutral';
    
    const intensityScore = absoluteScore / Math.sqrt(tokenCount);
    
    if (intensityScore > 0.5) return 'very high';
    if (intensityScore > 0.3) return 'high';
    if (intensityScore > 0.15) return 'medium';
    if (intensityScore > 0.05) return 'low';
    return 'very low';
  }

  applyBrandContext(result, brand) {
    // Apply brand-specific adjustments
    const brandContext = this.brandContexts.get(brand.toLowerCase());
    if (!brandContext) return result;

    let adjustedScore = result.score;
    
    // Adjust for brand reputation
    if (brandContext.reputation === 'positive') {
      adjustedScore += 0.5;
    } else if (brandContext.reputation === 'negative') {
      adjustedScore -= 0.5;
    }

    // Adjust for industry expectations
    if (brandContext.industry === 'luxury' && result.score > 0) {
      adjustedScore += 0.3; // Positive sentiment amplified for luxury brands
    }

    return {
      ...result,
      score: adjustedScore
    };
  }

  extractTopics(text, options = {}) {
    const {
      maxTopics = 5,
      minWordLength = 3,
      includeStemmed = false,
      language = 'en'
    } = options;

    try {
      // Pre-process text
      const processedText = this.preprocessText(text);
      const tokens = this.tokenizer.tokenize(processedText);
      
      // Filter and process tokens
      const meaningfulWords = tokens
        .filter(word => 
          word.length >= minWordLength && 
          !this.stopWords.has(word.toLowerCase()) &&
          !/^\d+$/.test(word) &&
          !this.isCommonWord(word)
        )
        .map(word => includeStemmed ? this.stemmer.stem(word) : word.toLowerCase());

      // Calculate word frequencies
      const wordFreq = {};
      meaningfulWords.forEach(word => {
        wordFreq[word] = (wordFreq[word] || 0) + 1;
      });

      // Calculate TF-IDF like scores (simplified)
      const scoredWords = Object.entries(wordFreq)
        .map(([word, freq]) => ({
          word,
          frequency: freq,
          score: this.calculateTopicScore(word, freq, meaningfulWords.length)
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, maxTopics);

      // Group similar words (basic stemming)
      const groupedTopics = this.groupSimilarTopics(scoredWords);

      return groupedTopics.map(topic => ({
        term: topic.word,
        score: topic.score,
        frequency: topic.frequency,
        relevance: this.calculateRelevance(topic.score)
      }));

    } catch (error) {
      console.error('Topic extraction error:', error);
      return [];
    }
  }

  calculateTopicScore(word, frequency, totalWords) {
    const tf = frequency / totalWords;
    const lengthBonus = Math.min(1, word.length / 10); // Prefer longer words
    const capitalizationBonus = /[A-Z]/.test(word) ? 0.2 : 0; // Proper nouns
    
    return (tf * 0.6) + (lengthBonus * 0.2) + (capitalizationBonus * 0.2);
  }

  groupSimilarTopics(topics) {
    const grouped = [];
    
    for (const topic of topics) {
      const stem = this.stemmer.stem(topic.word);
      const existing = grouped.find(t => this.stemmer.stem(t.word) === stem);
      
      if (existing) {
        // Merge similar topics
        existing.frequency += topic.frequency;
        existing.score = Math.max(existing.score, topic.score);
      } else {
        grouped.push({ ...topic });
      }
    }
    
    return grouped.sort((a, b) => b.score - a.score);
  }

  calculateRelevance(score) {
    if (score > 0.1) return 'high';
    if (score > 0.05) return 'medium';
    return 'low';
  }

  isCommonWord(word) {
    const commonWords = new Set([
      'this', 'that', 'have', 'with', 'they', 'what', 'from', 'been', 'were',
      'like', 'just', 'know', 'your', 'will', 'than', 'then', 'their', 'some'
    ]);
    return commonWords.has(word.toLowerCase());
  }

  preprocessText(text) {
    if (!text || typeof text !== 'string') return '';
    
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ') // Remove punctuation
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  }

  getAnalysisSuggestions(text) {
    const suggestions = [];
    
    if (text.length < 10) {
      suggestions.push('Text is very short, analysis may be inaccurate');
    }
    
    if (text.split(' ').length < 3) {
      suggestions.push('Consider providing more context for better analysis');
    }
    
    if (!/[a-z]/.test(text)) {
      suggestions.push('Text appears to be in all caps, which may affect sentiment');
    }
    
    return suggestions.length > 0 ? suggestions : ['Analysis appears reliable'];
  }

  // Method to add custom brand context
  addBrandContext(brand, context) {
    this.brandContexts.set(brand.toLowerCase(), context);
  }

  // Method to add custom sentiment words
  addCustomWords(words) {
    Object.assign(this.customDictionary, words);
  }

  // Batch analysis for multiple texts
  analyzeBatch(texts, options = {}) {
    return texts.map(text => this.analyze(text, options));
  }

  // Get analyzer statistics
  getStats() {
    return {
      customWordsCount: Object.keys(this.customDictionary).length,
      brandContextsCount: this.brandContexts.size,
      stopWordsCount: this.stopWords.size,
      version: '2.0.0',
      features: [
        'sentiment_analysis',
        'topic_extraction',
        'confidence_scoring',
        'brand_context',
        'batch_processing'
      ]
    };
  }

  // Validate text for analysis
  validateText(text) {
    if (!text || typeof text !== 'string') {
      return { valid: false, error: 'Text must be a non-empty string' };
    }
    
    if (text.trim().length < 3) {
      return { valid: false, error: 'Text is too short for meaningful analysis' };
    }
    
    const wordCount = text.split(/\s+/).length;
    if (wordCount > 1000) {
      return { valid: false, error: 'Text is too long for analysis' };
    }
    
    return { valid: true, wordCount };
  }
}

module.exports = new SentimentAnalyzer();