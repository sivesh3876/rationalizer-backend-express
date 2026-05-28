const pool = require("../../config/dbConnection");
const query = require("./queries/getTempQuery");
const ExcelJS = require("exceljs");

//Set the default similarity percentage here.
const percentageValue = 80;

/** Transitive closure of paragraphs linked by similarity ≈ 1 (100% match), same as rationalizer-backend grouping. */
async function buildFullMatchCluster(dbPool, startId) {
  const cluster = new Set([startId]);
  let prevSize = -1;
  while (cluster.size !== prevSize) {
    prevSize = cluster.size;
    const ids = Array.from(cluster);
    const res = await dbPool.query(
      `SELECT sourceparaid, desparaid
       FROM text_compare.similarity
       WHERE (sourceparaid = ANY($1::int[]) OR desparaid = ANY($1::int[]))
         AND NULLIF(TRIM(similarity::text), '') IS NOT NULL
         AND ABS(NULLIF(TRIM(similarity::text), '')::double precision - 1) < 1e-9`,
      [ids],
    );
    for (const row of res.rows) {
      cluster.add(row.sourceparaid);
      cluster.add(row.desparaid);
    }
  }
  return cluster;
}

/** First file code from template / filename (e.g. A001_DeferredAnuity or A002_x.pdf → A001 / A002). */
function fileCodeFromTemplateid(templateid) {
  const s = String(templateid ?? "")
    .replace(/\.pdf$/i, "")
    .trim();
  const part = s.split("_")[0];
  return part || "";
}

function normalizeDestinationIds(raw) {
  if (raw == null) return [];
  if (Array.isArray(raw)) {
    return [
      ...new Set(
        raw
          .map((x) => parseInt(x, 10))
          .filter((n) => !isNaN(n) && n > 0),
      ),
    ];
  }
  const n = parseInt(raw, 10);
  return !isNaN(n) && n > 0 ? [n] : [];
}

module.exports = {
  getTemplateData: (req, res) => {
    const isparent = true;
    pool.query(query.getTemplateParagraph, [isparent], (error, results) => {
      if (error) {
        console.error("getTemplateParagraph:", error.message);
        return res.status(500).json({
          error: "Database error fetching template paragraphs",
          detail: error.message,
        });
      }
      const rows = results.rows || [];
      let parcentParam = req.params.parcent;
      if (typeof parcentParam === "undefined" || parcentParam === "") {
        parcentParam = String(percentageValue);
      }
      const thresholdPct = parseFloat(parcentParam);
      const similarity_threshold = isNaN(thresholdPct)
        ? percentageValue / 100
        : thresholdPct / 100;
      const matched_count = rows.filter((row) => {
        const sim = parseFloat(row.similarity);
        return !isNaN(sim) && sim >= similarity_threshold;
      }).length;
      res.status(200).json({
        similarity_threshold,
        total: rows.length,
        matched_count,
        unmatched_count: rows.length - matched_count,
        data: rows,
      });
    });
  },

  getTemplateSimilarData: (req, res) => {
    let parcent = req.params.parcent;
    let id = parseInt(req.params.id);
    if (typeof parcent === "undefined" || parcent == "0")
      parcent = percentageValue / 100;
    else parcent = req.params.parcent / 100;
    pool.query(
      query.getSimilarParagraphByID,
      [parcent, id],
      (error, results) => {
        if (error) throw error;
        res.status(200).json(results.rows);
      },
    );
  },

  updateTemplate: (req, res) => {
    const updates = req.body;
    const updatePromises = updates.map((update) => {
      const id = parseInt(update.id);
      const content = update.finalcontent;
      return new Promise((resolve, reject) => {
        pool.query(
          query.updateParagraphByID,
          [content, id],
          (error, results) => {
            if (error) {
              reject(error);
            } else {
              resolve(results.rowCount);
            }
          },
        );
      });
    });
    Promise.all(updatePromises)
      .then((results) => {
        const totalUpdated = results.reduce((sum, count) => sum + count, 0);
        res
          .status(200)
          .json({ rowCount: totalUpdated, message: "Successfully updated" });
      })
      .catch((error) => {
        res.status(500).json({ error: error.message });
      });
  },

  /**
   * Title rules:
   * - With destinationIds: parent (req.body.id) gets sorted codes from parent templateid + only those
   *   destination rows (e.g. A001_A002); only listed destination paragraph ids get blank title.
   * - Without destinationIds (or empty): fallback — 100%-match cluster like rationalizer-backend load.
   */
  updateTitleTemplate: async (req, res) => {
    const parentId = parseInt(req.body.id, 10);
    if (isNaN(parentId)) {
      return res.status(400).json({ error: "Invalid ID format" });
    }
    const destinationIds = normalizeDestinationIds(
      req.body.destinationIds ?? req.body.desparaid ?? req.body.destination_ids,
    );
    try {
      if (destinationIds.length > 0) {
        const parentRes = await pool.query(
          `SELECT id, templateid, isparent FROM text_compare.paragraph WHERE id = $1`,
          [parentId],
        );
        if (parentRes.rows.length === 0) {
          return res.status(404).json({ error: "Parent paragraph not found" });
        }
        const parentRow = parentRes.rows[0];
        const destOnly = [...new Set(destinationIds)].filter(
          (did) => did !== parentId,
        );

        const destRes =
          destOnly.length > 0
            ? await pool.query(
                `SELECT id, templateid FROM text_compare.paragraph WHERE id = ANY($1::int[])`,
                [destOnly],
              )
            : { rows: [] };

        const templateids = [
          parentRow.templateid,
          ...destRes.rows.map((r) => r.templateid),
        ];
        const codes = [
          ...new Set(templateids.map(fileCodeFromTemplateid).filter(Boolean)),
        ].sort();
        const title = codes.join("_");

        const upParent = await pool.query(
          `UPDATE text_compare.paragraph SET title = $1 WHERE id = $2 AND isparent = true`,
          [title, parentId],
        );

        const toBlank = destRes.rows.map((r) => r.id);
        let destCleared = 0;
        if (toBlank.length > 0) {
          const upDest = await pool.query(
            `UPDATE text_compare.paragraph SET title = '' WHERE id = ANY($1::int[])`,
            [toBlank],
          );
          destCleared = upDest.rowCount;
        }

        return res.status(200).json({
          rowCount: upParent.rowCount,
          message: "Successfully updated",
          title,
          destinationTitlesCleared: destCleared,
          mode: "selected_destinations",
        });
      }

      const cluster = await buildFullMatchCluster(pool, parentId);
      const ids = Array.from(cluster);
      if (ids.length === 0) {
        return res.status(404).json({ error: "Paragraph not found in cluster" });
      }
      const paraRes = await pool.query(
        `SELECT id, templateid, isparent FROM text_compare.paragraph WHERE id = ANY($1::int[])`,
        [ids],
      );
      const rows = paraRes.rows || [];
      if (rows.length === 0) {
        return res.status(404).json({ error: "Paragraph not found" });
      }
      const codes = [
        ...new Set(rows.map((r) => fileCodeFromTemplateid(r.templateid))),
      ].sort();
      const title = codes.join("_");
      const parentIds = rows.filter((r) => r.isparent === true).map((r) => r.id);
      const childIds = rows.filter((r) => r.isparent !== true).map((r) => r.id);
      let parentsUpdated = 0;
      if (parentIds.length > 0) {
        const up = await pool.query(
          `UPDATE text_compare.paragraph SET title = $1 WHERE id = ANY($2::int[])`,
          [title, parentIds],
        );
        parentsUpdated = up.rowCount;
      }
      if (childIds.length > 0) {
        await pool.query(
          `UPDATE text_compare.paragraph SET title = '' WHERE id = ANY($1::int[])`,
          [childIds],
        );
      }
      return res.status(200).json({
        rowCount: parentsUpdated,
        message: "Successfully updated",
        title,
        clusterSize: ids.length,
        mode: "full_match_cluster",
      });
    } catch (error) {
      console.error("updateTitleTemplate:", error.message);
      return res.status(500).json({ error: error.message });
    }
  },

  updateStatusTemplate: (req, res) => {
    let id = parseInt(req.body.id);
    pool.query(query.updateParagraphMappedByID, [id], (error, results) => {
      if (error) throw error;
      res
        .status(200)
        .json({ rowCount: results.rowCount, message: "Successfully updated" });
    });
  },

  getContentAnalysis: (req, res) => {
    let percentage = req.params.percentage;
    let id = parseInt(req.params.id);

    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid ID format" });
    }

    if (typeof percentage === "undefined" || percentage == "0") {
      percentage = percentageValue / 100;
    } else {
      percentage = percentage / 100;
    }

    // Query to get only matched content ordered by similarity (highest first)
    const matchedQuery = `
      SELECT 
        m.filename as destinationFile, 
        s.sourcepara, 
        s.desparaid, 
        s.despara, 
        s.similarity,
        p.finalcontent,
        p.pagenumber,
        p.ismapped,
        p.templateid
      FROM text_compare.similarity s 
      JOIN text_compare.paragraph p ON p.id = s.desparaid  
      JOIN text_compare.master_template m ON m.id = p.masterid  
      WHERE s.similarity >= $1 AND s.sourceparaid = $2 
      ORDER BY s.similarity DESC
    `;

    pool.query(matchedQuery, [percentage, id], (error, results) => {
      if (error) {
        return res
          .status(500)
          .json({ error: "Database error fetching matched content" });
      }

      res.status(200).json({
        total: results.rows.length,
        similarity_threshold: percentage,
        data: results.rows,
      });
    });
  },

  searchByID: (req, res) => {
    let id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid ID format" });
    }
    pool.query(query.getTemplateByID, [id], (error, results) => {
      if (error) {
        return res.status(500).json({ error: "Database error" });
      }
      if (results.rows.length === 0) {
        return res.status(404).json({ error: "Data not found" });
      }
      return res.status(200).json(results.rows[0]);
    });
  },

  /**
   * Single .xlsx: sheet 1 = parent summary (same as template list);
   * sheet 2 = every similarity match row for parent source paragraphs.
   * GET /api/template/export/excel/:percentage?
   */
  exportContentAnalysisExcel: async (req, res) => {
    let pctParam = req.params.percentage;
    if (typeof pctParam === "undefined" || pctParam === "") {
      pctParam = String(percentageValue);
    }
    const pctNum = parseFloat(pctParam);
    const thresholdLabel = Number.isFinite(pctNum) ? Math.round(pctNum) : percentageValue;

    try {
      const [summaryRes, detailRes] = await Promise.all([
        pool.query(query.getTemplateParagraph, [true]),
        pool.query(query.getAllSimilarityRowsForParents, []),
      ]);

      const summaryRows = summaryRes.rows || [];
      const detailRows = detailRes.rows || [];

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Rationalizer";
      workbook.created = new Date();

      const sheet1 = workbook.addWorksheet("Parent documents", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      sheet1.columns = [
        { header: "Document ID", key: "id", width: 12 },
        { header: "Filename", key: "filename", width: 28 },
        { header: "Page", key: "pagenumber", width: 8 },
        { header: "Title", key: "title", width: 28 },
        { header: "Paragraph (raw)", key: "paragraph", width: 45 },
        { header: "Final content", key: "finalcontent", width: 45 },
        { header: "Max similarity (0–1)", key: "similarity", width: 18 },
      ];
      summaryRows.forEach((row) => {
        sheet1.addRow({
          id: row.id,
          filename: row.filename != null ? String(row.filename).trim() : "",
          pagenumber: row.pagenumber,
          title: row.title != null ? String(row.title).trim() : "",
          paragraph: row.paragraph != null ? String(row.paragraph).trim() : "",
          finalcontent: row.finalcontent != null ? String(row.finalcontent).trim() : "",
          similarity:
            row.similarity != null ? Number(row.similarity) : 0,
        });
      });
      sheet1.getRow(1).font = { bold: true };

      const sheet2 = workbook.addWorksheet("Similarity matches", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      sheet2.columns = [
        { header: "Source paragraph ID", key: "source_paragraph_id", width: 16 },
        { header: "Source template ID", key: "source_template_id", width: 20 },
        { header: "Source page", key: "source_page", width: 10 },
        { header: "Source title", key: "source_title", width: 24 },
        { header: "Source paragraph (raw)", key: "source_paragraph", width: 40 },
        { header: "Source final content", key: "source_final_content", width: 40 },
        { header: "Source snippet (from similarity)", key: "source_para_snippet", width: 35 },
        { header: "Destination file", key: "destination_file", width: 35 },
        { header: "Destination paragraph ID", key: "destination_paragraph_id", width: 18 },
        { header: "Dest. page", key: "destination_page", width: 10 },
        { header: "Destination template ID", key: "destination_template_id", width: 22 },
        { header: "Destination title", key: "destination_title", width: 24 },
        { header: "Destination final content", key: "destination_final_content", width: 40 },
        { header: "Destination snippet", key: "destination_para_snippet", width: 35 },
        { header: "Similarity (0–1)", key: "similarity", width: 16 },
        { header: "Dest. mapped", key: "destination_ismapped", width: 12 },
      ];
      detailRows.forEach((row) => {
        sheet2.addRow({
          source_paragraph_id: row.source_paragraph_id,
          source_template_id:
            row.source_template_id != null
              ? String(row.source_template_id).trim()
              : "",
          source_page: row.source_page,
          source_title:
            row.source_title != null ? String(row.source_title).trim() : "",
          source_paragraph:
            row.source_paragraph != null
              ? String(row.source_paragraph).trim()
              : "",
          source_final_content:
            row.source_final_content != null
              ? String(row.source_final_content).trim()
              : "",
          source_para_snippet:
            row.source_para_snippet != null
              ? String(row.source_para_snippet).trim()
              : "",
          destination_file:
            row.destination_file != null
              ? String(row.destination_file).trim()
              : "",
          destination_paragraph_id: row.destination_paragraph_id,
          destination_page: row.destination_page,
          destination_template_id:
            row.destination_template_id != null
              ? String(row.destination_template_id).trim()
              : "",
          destination_title:
            row.destination_title != null
              ? String(row.destination_title).trim()
              : "",
          destination_final_content:
            row.destination_final_content != null
              ? String(row.destination_final_content).trim()
              : "",
          destination_para_snippet:
            row.destination_para_snippet != null
              ? String(row.destination_para_snippet).trim()
              : "",
          similarity:
            row.similarity != null ? Number(row.similarity) : "",
          destination_ismapped:
            row.destination_ismapped === true
              ? "Yes"
              : row.destination_ismapped === false
                ? "No"
                : "",
        });
      });
      sheet2.getRow(1).font = { bold: true };

      const safeDate = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const filename = `ContentAnalysis_${thresholdLabel}pct_${safeDate}.xlsx`;

      const buffer = await workbook.xlsx.writeBuffer();
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`,
      );
      return res.status(200).send(Buffer.from(buffer));
    } catch (error) {
      console.error("exportContentAnalysisExcel:", error.message);
      return res.status(500).json({
        error: "Failed to export Excel",
        detail: error.message,
      });
    }
  },
};
