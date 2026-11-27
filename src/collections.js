const field = (name, column = name, type = 'text') => ({name, column, type});

const definitions = {
  novafit_clients: {
    table: 'clients',
    prefix: 'client',
    fields: [
      field('id'),
      field('name'),
      field('phone'),
      field('plan'),
      field('status'),
      field('left', 'left_text'),
      field('debt'),
      field('branch'),
      field('start', 'start_date'),
      field('end', 'end_date'),
    ],
  },
  novafit_payments: {
    table: 'payments',
    prefix: 'pay',
    fields: [
      field('id'),
      field('date'),
      field('client'),
      field('amount'),
      field('method'),
      field('status'),
      field('note'),
    ],
  },
  novafit_staff: {
    table: 'staff',
    prefix: 'staff',
    fields: [
      field('id'),
      field('name'),
      field('phone'),
      field('role'),
      field('branch'),
      field('duty'),
      field('initials'),
      field('color'),
      field('permissions', 'permissions_json', 'json'),
    ],
    secret: true,
  },
  novafit_inventory: {
    table: 'inventory',
    prefix: 'inv',
    fields: [
      field('id'),
      field('name'),
      field('category'),
      field('qty', 'qty', 'int'),
      field('price'),
      field('branch'),
    ],
  },
  novafit_expenses: {
    table: 'expenses',
    prefix: 'exp',
    fields: [
      field('id'),
      field('date'),
      field('cat'),
      field('desc'),
      field('amount'),
    ],
  },
  novafit_attendance: {
    table: 'attendance',
    prefix: 'att',
    fields: [
      field('id'),
      field('date'),
      field('time'),
      field('client'),
      field('branch'),
      field('status'),
      field('markedBy', 'marked_by'),
    ],
  },
  novafit_sales: {
    table: 'sales',
    prefix: 'sale',
    fields: [
      field('id'),
      field('date'),
      field('time'),
      field('product'),
      field('client'),
      field('qty', 'qty', 'int'),
      field('price'),
      field('total'),
      field('totalValue', 'total_value', 'int'),
      field('method'),
      field('seller'),
    ],
  },
};

const seedKeys = {
  novafit_clients: 'fp',
  novafit_payments: 'pp',
  novafit_staff: 'mp',
  novafit_inventory: 'vp',
  novafit_expenses: 'hp',
  novafit_attendance: 'yp',
  novafit_sales: 'gp',
};

const collections = Object.keys(definitions);

module.exports = {definitions, seedKeys, collections, field};
