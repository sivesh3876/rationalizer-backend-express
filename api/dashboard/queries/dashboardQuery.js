/**
 * Metrics align with GET /api/template/:threshold — parent paragraphs only (isparent = true),
 * max similarity per source paragraph, threshold as decimal 0–1 (e.g. 80 → 0.8).
 * text_compare.similarity.similarity is character; cast to numeric when aggregating.
 */
const PARENT_MAX_CTE = `parent_max AS (
  SELECT
    p.id,
    COALESCE(MAX(NULLIF(TRIM(s.similarity::text), '')::numeric), 0)::numeric AS max_sim
  FROM text_compare.paragraph p
  LEFT JOIN text_compare.similarity s ON s.sourceparaid = p.id
  WHERE p.isparent = true
  GROUP BY p.id
)`;

const dashboardQueries = {
  /** $1 = similarity threshold (0–1), same rule as template list */
  getContentStats: () => `
    WITH ${PARENT_MAX_CTE}
    SELECT
      COUNT(*)::int AS total_paragraphs,
      COUNT(*) FILTER (WHERE max_sim >= $1::numeric)::int AS matched_count,
      COUNT(*) FILTER (WHERE max_sim < $1::numeric)::int AS unmatched_count
    FROM parent_max
  `,

  getAverageSimilarity: () => `
    WITH ${PARENT_MAX_CTE}
    SELECT COALESCE(ROUND(AVG(max_sim * 100)::numeric, 2), 0)::float AS avg_similarity
    FROM parent_max
  `,

  /** Buckets use max_sim as 0–1 → multiply by 100 for % bands */
  getSimilarityDistribution: () => `
    WITH ${PARENT_MAX_CTE}
    SELECT
      similarity_range,
      COUNT(*)::bigint AS count
    FROM (
      SELECT
        CASE
          WHEN max_sim * 100 >= 90 THEN '90-100%'
          WHEN max_sim * 100 >= 80 THEN '80-89%'
          WHEN max_sim * 100 >= 70 THEN '70-79%'
          WHEN max_sim * 100 >= 60 THEN '60-69%'
          WHEN max_sim * 100 >= 50 THEN '50-59%'
          ELSE 'Below 50%'
        END AS similarity_range
      FROM parent_max
    ) ranges
    GROUP BY similarity_range
  `,

  getMonthlyTrends: () => `
    SELECT
      EXTRACT(MONTH FROM startdate)::int AS month_num,
      TO_CHAR(startdate, 'Mon') AS month,
      COALESCE(COUNT(*) FILTER (WHERE status = 'completed'), 0)::bigint AS matched,
      COALESCE(COUNT(*) FILTER (WHERE status IS DISTINCT FROM 'completed'), 0)::bigint AS unmatched
    FROM text_compare.master_template
    WHERE startdate >= CURRENT_DATE - INTERVAL '6 months'
    GROUP BY EXTRACT(MONTH FROM startdate), TO_CHAR(startdate, 'Mon')
    ORDER BY month_num
    LIMIT 6
  `,

  getSystemMetrics: () => `
    SELECT
      COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(enddate, startdate) - startdate)))::numeric, 2), 0)::float AS avg_processing_time,
      COALESCE(COUNT(*) FILTER (WHERE status = 'completed'), 0)::int AS successful_processes,
      COALESCE(COUNT(*) FILTER (WHERE status IS DISTINCT FROM 'completed'), 0)::int AS failed_processes,
      COALESCE(COUNT(*), 0)::int AS total_processes
    FROM text_compare.master_template
    WHERE startdate >= CURRENT_DATE - INTERVAL '30 days'
  `,

  getDailyProcessed: () => `
    SELECT COALESCE(COUNT(*), 0)::int AS daily_count
    FROM text_compare.master_template
    WHERE DATE(startdate) = CURRENT_DATE
  `,
};

module.exports = dashboardQueries;
