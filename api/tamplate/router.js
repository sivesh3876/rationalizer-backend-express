const { getTemplateData, getTemplateSimilarData, updateTemplate, updateStatusTemplate, updateTitleTemplate, searchByID, getContentAnalysis, exportContentAnalysisExcel } = require('./controller');

const router = require("express").Router();

router.get("/export/excel/:percentage?", exportContentAnalysisExcel);

router.get("/:parcent?", getTemplateData);
router.get("/similarity/:parcent?/:id", getTemplateSimilarData);
router.get("/analysis/:percentage/:id", getContentAnalysis);
router.post("/update", updateTemplate);
router.post("/update/title", updateTitleTemplate);
router.post("/update/status", updateStatusTemplate);
router.get("/search/:id",searchByID);

module.exports = router;
