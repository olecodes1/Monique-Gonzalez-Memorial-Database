const noopQuery = () => Promise.resolve([]);
const noopOne = () => Promise.resolve(undefined);
const noopExecute = () => Promise.resolve({ insertId: 1 });

module.exports = {
  dbConfigured: () => true,
  query: noopQuery,
  queryOne: noopOne,
  execute: noopExecute,
};