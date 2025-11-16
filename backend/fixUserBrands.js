const mongoose = require('mongoose');
const User = require('./models/User');

const fixUserBrands = async () => {
  try {
    // Connect to your database
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/yourdb', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    
    console.log('Connected to database');
    
    const users = await User.find({});
    console.log(`Found ${users.length} users to check`);
    
    let fixedCount = 0;
    
    for (const user of users) {
      let needsUpdate = false;
      
      if (user.brands && Array.isArray(user.brands)) {
        const fixedBrands = user.brands.map(brand => {
          if (typeof brand === 'string') {
            needsUpdate = true;
            return {
              name: brand.trim(),
              isActive: true,
              createdAt: new Date()
            };
          } else if (brand && typeof brand === 'object') {
            if (!brand.name || brand.name.trim() === '') {
              needsUpdate = true;
              return null; // Remove invalid brands
            }
            return {
              name: brand.name.trim(),
              isActive: brand.isActive !== undefined ? brand.isActive : true,
              createdAt: brand.createdAt || user.createdAt
            };
          }
          return brand;
        }).filter(brand => brand !== null); // Remove null entries
        
        if (needsUpdate) {
          user.brands = fixedBrands;
          await user.save();
          fixedCount++;
          console.log(`Fixed brands for user: ${user.email}`);
        }
      }
    }
    
    console.log(`✅ Fixed ${fixedCount} users with invalid brand data`);
    process.exit(0);
  } catch (error) {
    console.error('❌ Error fixing user brands:', error);
    process.exit(1);
  }
};

fixUserBrands();