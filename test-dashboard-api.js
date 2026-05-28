const axios = require('axios');

async function testDashboardAPI() {
    try {
        console.log('Testing Dashboard API...');
        const response = await axios.get('http://localhost:3002/api/dashboard');
        
        console.log('✅ API Response Status:', response.status);
        console.log('✅ API Response Data:', JSON.stringify(response.data, null, 2));
        
        if (response.data.success) {
            console.log('✅ Dashboard API is working correctly!');
        } else {
            console.log('❌ API returned success: false');
        }
    } catch (error) {
        console.log('❌ Error testing Dashboard API:');
        console.log('Error message:', error.message);
        if (error.response) {
            console.log('Response status:', error.response.status);
            console.log('Response data:', error.response.data);
        }
    }
}

// Run the test
testDashboardAPI();