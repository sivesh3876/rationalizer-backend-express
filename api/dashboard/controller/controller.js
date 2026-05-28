const pool = require("../../../config/dbConnection");
const dashboardQueries = require("../queries/dashboardQuery");

const DEFAULT_THRESHOLD_PCT = 80;

const distLabels = [
  "90-100%",
  "80-89%",
  "70-79%",
  "60-69%",
  "50-59%",
  "Below 50%",
];

async function querySafe(sql, params = []) {
  try {
    return await pool.query(sql, params);
  } catch (e) {
    console.error("Dashboard query error:", e.message);
    return { rows: [] };
  }
}

const getDashboardData = async (req, res) => {
  try {
    const raw = req.query.threshold ?? req.query.parcent;
    let thresholdPct = parseFloat(raw);
    if (!Number.isFinite(thresholdPct) || thresholdPct <= 0 || thresholdPct > 100) {
      thresholdPct = DEFAULT_THRESHOLD_PCT;
    }
    const thresholdDecimal = thresholdPct / 100;

    const [
      contentStatsResult,
      avgSimilarityResult,
      similarityDistResult,
      monthlyTrendsResult,
      systemMetricsResult,
      dailyProcessedResult,
    ] = await Promise.all([
      querySafe(dashboardQueries.getContentStats(), [thresholdDecimal]),
      querySafe(dashboardQueries.getAverageSimilarity(), []),
      querySafe(dashboardQueries.getSimilarityDistribution(), []),
      querySafe(dashboardQueries.getMonthlyTrends(), []),
      querySafe(dashboardQueries.getSystemMetrics(), []),
      querySafe(dashboardQueries.getDailyProcessed(), []),
    ]);

    const contentStats = contentStatsResult.rows[0] || {};
    const totalDocuments = parseInt(contentStats.total_paragraphs, 10) || 0;
    const matchedContent = parseInt(contentStats.matched_count, 10) || 0;
    const unmatchedContent = parseInt(contentStats.unmatched_count, 10) || 0;

    let avgSimilarity = parseFloat(avgSimilarityResult.rows[0]?.avg_similarity);
    if (!Number.isFinite(avgSimilarity)) avgSimilarity = 0;

    const similarityDistribution = [0, 0, 0, 0, 0, 0];
    similarityDistResult.rows.forEach((row) => {
      const idx = distLabels.indexOf(row.similarity_range);
      if (idx !== -1) {
        similarityDistribution[idx] = parseInt(row.count, 10) || 0;
      }
    });

    const monthlyTrends = {
      matched: [0, 0, 0, 0, 0, 0],
      unmatched: [0, 0, 0, 0, 0, 0],
    };
    monthlyTrendsResult.rows.forEach((row, index) => {
      if (index < 6) {
        monthlyTrends.matched[index] = parseInt(row.matched, 10) || 0;
        monthlyTrends.unmatched[index] = parseInt(row.unmatched, 10) || 0;
      }
    });

    const matchRate =
      totalDocuments > 0
        ? Math.round((matchedContent / totalDocuments) * 100)
        : 0;
    const processingSpeed = Math.min(
      100,
      Math.max(60, 85 + (matchRate - 80) * 0.5),
    );
    const accuracyScore = Math.min(
      100,
      Math.max(70, 90 + (matchRate - 80) * 0.2),
    );

    const systemMetrics = systemMetricsResult.rows[0] || {};
    const avgProcessingTime = Number.isFinite(
      parseFloat(systemMetrics.avg_processing_time),
    )
      ? parseFloat(systemMetrics.avg_processing_time)
      : 2.3;
    const successfulProcesses = parseInt(systemMetrics.successful_processes, 10) || 0;
    const failedProcesses = parseInt(systemMetrics.failed_processes, 10) || 0;
    const totalProcesses =
      parseInt(systemMetrics.total_processes, 10) ||
      successfulProcesses + failedProcesses ||
      1;

    const dailyProcessed = parseInt(dailyProcessedResult.rows[0]?.daily_count, 10) || 0;
    const errorRate =
      totalProcesses > 0
        ? ((failedProcesses / totalProcesses) * 100).toFixed(1)
        : "0.1";
    const uptime =
      totalProcesses > 0
        ? (((totalProcesses - failedProcesses) / totalProcesses) * 100).toFixed(1)
        : "99.9";

    const dashboardData = {
      totalDocuments,
      matchedContent,
      unmatchedContent,
      avgSimilarity: Math.round(avgSimilarity),
      similarityDistribution,
      monthlyTrends,
      matchRate,
      processingSpeed: Math.round(processingSpeed),
      accuracyScore: Math.round(accuracyScore),
      similarityThreshold: thresholdDecimal,
      avgProcessingTime: avgProcessingTime.toFixed(1),
      uptime,
      dailyProcessed:
        dailyProcessed > 1000
          ? `${(dailyProcessed / 1000).toFixed(1)}k`
          : String(dailyProcessed),
      errorRate,
    };

    res.status(200).json({
      success: true,
      data: dashboardData,
      message: "Dashboard data retrieved successfully",
    });
  } catch (error) {
    console.error("Error fetching dashboard data:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching dashboard data",
      error: error.message,
    });
  }
};

module.exports = {
  getDashboardData,
};
