const pool = require('../../config/dbConnection');


module.exports = {
    getTemplate:(id, callBack )=> {
         pool.query(" SELECT * FROM text_compare.paragraph where id > ?" ,
         [id],
        (error, results, fields)=>{
            if(error) {
              return callBack(error)
            }
            console.log(results);
            return callBack(null, results);
         }
        );
    }
};