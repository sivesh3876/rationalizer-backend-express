const pool = require('../../../config/dbConnection');
const query = require('../queries/userQuery');



module.exports = {
     login: (req, res) => {
      username = req.body.username;
      password = req.body.password;
      console.log(username);
      pool.query(query.registration, [username, password], (error, results)=>{
               if(error) throw error;
               res.status(200).json(results);

            })
      }
}