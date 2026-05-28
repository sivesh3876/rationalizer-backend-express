const pool = require('./config/dbConnection');

async function debugSimilarityTable() {
    try {
        console.log('Checking similarity table structure and sample data...');
        
        // Check table structure
        const structureQuery = `
            SELECT column_name, data_type, character_maximum_length 
            FROM information_schema.columns 
            WHERE table_schema = 'text_compare' 
            AND table_name = 'similarity'
            ORDER BY ordinal_position;
        `;
        
        const structure = await pool.query(structureQuery);
        console.log('\n📋 Table Structure:');
        console.table(structure.rows);
        
        // Check sample data
        const sampleQuery = `
            SELECT similarity, COUNT(*) as count
            FROM text_compare.similarity 
            WHERE similarity IS NOT NULL 
            GROUP BY similarity 
            ORDER BY count DESC 
            LIMIT 10;
        `;
        
        const sample = await pool.query(sampleQuery);
        console.log('\n📊 Sample Similarity Values:');
        console.table(sample.rows);
        
        // Check for numeric values
        const numericQuery = `
            SELECT 
                COUNT(*) as total_rows,
                COUNT(CASE WHEN similarity IS NOT NULL AND similarity != '' THEN 1 END) as non_empty,
                COUNT(CASE WHEN similarity ~ '^[0-9]+\.?[0-9]*$' THEN 1 END) as numeric_values
            FROM text_compare.similarity;
        `;
        
        const numeric = await pool.query(numericQuery);
        console.log('\n🔢 Numeric Analysis:');
        console.table(numeric.rows);
        
    } catch (error) {
        console.error('❌ Error debugging similarity table:', error.message);
    } finally {
        process.exit(0);
    }
}

debugSimilarityTable();