


// const getTemplateParagraphBKP= `SELECT  m.filename sourceFile, s.sourceparaid, s.sourcepara 
//                               FROM text_compare.similarity s 
//                               left join text_compare.paragraph p  on p.id  = s.sourceparaid 
//                               left join text_compare.master_template m on m.id = p.masterid  
//                               where s.similarity >= $1
//                               group by  m.filename, s.sourceparaid, s.sourcepara 
//                               order by s.sourceparaid asc`   


// const getTemplateParagraph  = `select m.filename,p.paragraph, p.id from text_compare.paragraph p 
//                               left join text_compare.master_template m on m.id = p.masterid 
//                               where p.id not in(
//                               with tempData as ( SELECT   s.similarity, s.sourceparaid, s.desparaid, s.sourcepara, s.despara 
//                                                FROM text_compare.similarity s 
//                                                 join text_compare.paragraph p  on p.id  = s.sourceparaid 
//                                                 order by s.sourceparaid asc
//                                                )
//                                select desparaid  from tempData where similarity >= $1 
//                               )`;


// const getTemplateParagraph = ` with tempData1  as (select m.filename,p.paragraph, p.id,p.finalcontent,p.pagenumber 
//                                 from text_compare.paragraph p 
//                                 left join text_compare.master_template m on m.id = p.masterid 
//                               where p.id not in(
//                               with tempData as ( SELECT   s.similarity, s.sourceparaid, s.desparaid, s.sourcepara, s.despara 
//                               FROM text_compare.similarity s 
//                               join text_compare.paragraph p  on p.id  = s.sourceparaid 
//                               order by s.sourceparaid asc
//                               )
//                               select desparaid  from tempData where similarity >= $1
//                               )
//                               )
//                               select  tempData1.id as id, filename, paragraph,finalcontent,pagenumber, max(s.similarity) as similarity from tempData1
//                               join text_compare.similarity s on s.sourceparaid  = tempData1.id
//                               group by tempData1.id, tempdata1.filename, tempdata1.paragraph,finalcontent,pagenumber`

// Max similarity per source paragraph (so list can be ordered with best matches first).
// NOTE: text_compare.similarity.similarity is stored as character; cast to numeric for MAX/ORDER BY.
const getTemplateParagraph = `
  SELECT
    p.id AS id,
    p.templateid AS filename,
    p.pagenumber AS pagenumber,
    p.paragraph AS paragraph,
    rtrim(COALESCE(p.title::text, '')) AS title,
    p.finalcontent,
    COALESCE(s_agg.max_similarity, 0)::double precision AS similarity
  FROM text_compare.paragraph p
  LEFT JOIN (
    SELECT
      sourceparaid,
      MAX(NULLIF(TRIM(similarity::text), '')::numeric) AS max_similarity
    FROM text_compare.similarity
    GROUP BY sourceparaid
  ) s_agg ON s_agg.sourceparaid = p.id
  WHERE p.isparent = $1
  ORDER BY s_agg.max_similarity DESC NULLS LAST, p.id ASC
`;

const getSimilarParagraphByID = ` SELECT  m.filename destinationFile, s.sourcepara, s.desparaid , s.despara, s.similarity,p.finalcontent,p.pagenumber,p.ismapped,p.templateid  
                                   FROM text_compare.similarity s 
                                   join text_compare.paragraph p on p.id  = s.desparaid  
                                   join text_compare.master_template m on m.id = p.masterid  
                                   where s.similarity >= $1 and 
                                   s.sourceparaid  = $2 
                                   order  by s.similarity`;

const updateParagraphByID = ` UPDATE text_compare.paragraph SET ismapped = true, finalcontent= $1 WHERE id= $2 AND isparent = true`;

const updateChildTitleByID = `UPDATE text_compare.paragraph SET title = ' ' where ismapped = true And id = $1 `;

const updateParagraphMappedByID = ` UPDATE text_compare.paragraph SET ismapped=true WHERE id= $1`;

const updateParagraphTitleByID = ` UPDATE text_compare.paragraph SET title= $1 WHERE id= $2`;

const getTemplateByID = `select p.id as id , p.templateid as filename, p.pagenumber as pagenumber, p.paragraph as paragraph, p.finalcontent as finalcontent from text_compare.paragraph p where p.id = $1`;

/** Every similarity row where the source paragraph is a parent (for Excel export sheet 2). */
const getAllSimilarityRowsForParents = `
  SELECT
    s.sourceparaid AS source_paragraph_id,
    s.sourcepara AS source_para_snippet,
    p_src.templateid AS source_template_id,
    p_src.pagenumber AS source_page,
    rtrim(p_src.paragraph::text) AS source_paragraph,
    rtrim(COALESCE(p_src.title::text, '')) AS source_title,
    rtrim(p_src.finalcontent::text) AS source_final_content,
    m.filename AS destination_file,
    s.desparaid AS destination_paragraph_id,
    s.despara AS destination_para_snippet,
    rtrim(COALESCE(p_dest.title::text, '')) AS destination_title,
    rtrim(p_dest.finalcontent::text) AS destination_final_content,
    p_dest.pagenumber AS destination_page,
    p_dest.templateid AS destination_template_id,
    p_dest.ismapped AS destination_ismapped,
    NULLIF(TRIM(s.similarity::text), '')::double precision AS similarity
  FROM text_compare.similarity s
  JOIN text_compare.paragraph p_src ON p_src.id = s.sourceparaid AND p_src.isparent = TRUE
  JOIN text_compare.paragraph p_dest ON p_dest.id = s.desparaid
  JOIN text_compare.master_template m ON m.id = p_dest.masterid
  ORDER BY s.sourceparaid ASC, similarity DESC NULLS LAST
`;

module.exports = {
  getTemplateParagraph,
  getSimilarParagraphByID,
  updateParagraphByID,
  updateParagraphMappedByID,
  updateParagraphTitleByID,
  getTemplateByID,
  updateChildTitleByID,
  getAllSimilarityRowsForParents,
};

