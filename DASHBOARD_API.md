# Dashboard API Documentation

## Overview
The Dashboard API provides comprehensive analytics data for the Rationalizer application, including document processing statistics, similarity metrics, and system performance indicators.

## Endpoint

### GET /api/dashboard
Retrieves all dashboard analytics data.

**URL:** `http://localhost:3002/api/dashboard`

**Method:** `GET`

**Response Format:**
```json
{
  "success": true,
  "data": {
    "totalDocuments": 1250,
    "matchedContent": 892,
    "unmatchedContent": 358,
    "avgSimilarity": 78,
    "similarityDistribution": [125, 267, 245, 189, 98, 45],
    "monthlyTrends": {
      "matched": [65, 72, 68, 75, 82, 78],
      "unmatched": [35, 28, 32, 25, 18, 22]
    },
    "matchRate": 71,
    "processingSpeed": 85,
    "accuracyScore": 92,
    "avgProcessingTime": "2.3",
    "uptime": "99.9",
    "dailyProcessed": "1.2k",
    "errorRate": "0.1"
  },
  "message": "Dashboard data retrieved successfully"
}
```

## Data Fields Description

### Core Metrics
- **totalDocuments**: Total number of documents processed
- **matchedContent**: Number of paragraphs with successful matches
- **unmatchedContent**: Number of paragraphs without matches
- **avgSimilarity**: Average similarity score across all comparisons

### Charts Data
- **similarityDistribution**: Array of 6 values representing distribution across similarity ranges:
  - Index 0: 90-100% similarity
  - Index 1: 80-89% similarity
  - Index 2: 70-79% similarity
  - Index 3: 60-69% similarity
  - Index 4: 50-59% similarity
  - Index 5: Below 50% similarity

- **monthlyTrends**: Object containing matched and unmatched trends for last 6 months
  - **matched**: Array of matched content counts per month
  - **unmatched**: Array of unmatched content counts per month

### Performance Metrics
- **matchRate**: Percentage of successful matches
- **processingSpeed**: System processing efficiency percentage
- **accuracyScore**: Overall accuracy score percentage
- **avgProcessingTime**: Average time to process documents (in seconds)
- **uptime**: System uptime percentage
- **dailyProcessed**: Number of documents processed today (formatted as string)
- **errorRate**: Error rate percentage

## Database Tables Used

The API queries the following tables:
- `text_compare.master_template`: Document processing records
- `text_compare.paragraph`: Individual paragraph data
- `text_compare.similarity`: Similarity comparison results

## Error Handling

If an error occurs, the API returns:
```json
{
  "success": false,
  "message": "Error fetching dashboard data",
  "error": "Detailed error message"
}
```

## Testing

To test the API, you can:

1. Start the backend server:
   ```bash
   cd rationalizer-backend-express
   npm start
   ```

2. Run the test script:
   ```bash
   node test-dashboard-api.js
   ```

3. Or use curl:
   ```bash
   curl http://localhost:3002/api/dashboard
   ```

## Frontend Integration

The frontend automatically fetches dashboard data on load and provides a refresh button. The data is used to populate:
- Key metric cards
- Similarity distribution chart
- Monthly trends chart
- Content analysis pie chart
- Processing efficiency indicators
- System performance metrics

## Performance Considerations

- All database queries are executed in parallel for optimal performance
- Results are cached at the application level
- Consider implementing Redis caching for high-traffic scenarios
- Database indexes should be created on frequently queried columns (startdate, status, ismatched, etc.)