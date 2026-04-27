/*const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'formulario' // Asegúrate que este sea el nombre de tu BD
});

db.connect((err) => {
    if (err) console.error('Error conectando a la BD:', err);
    else console.log('Conectado a MySQL');
});

// ==========================================
// RUTAS PARA EL LISTADO DE FORMULARIOS
// ==========================================

// GET: Obtener todos los formularios
app.get('/api/forms', (req, res) => {
    db.query('SELECT * FROM FOR_Formulario', (err, results) => {
        if (err) res.status(500).send(err);
        else res.json(results);
    });
});

// POST: Crear un nuevo formulario (ESTE ES EL QUE TE DABA 404)
app.post('/api/forms', (req, res) => {
    const { de_nombre, de_descripcion } = req.body;
    const sql = 'INSERT INTO FOR_Formulario (de_nombre, de_descripcion) VALUES (?, ?)';
    db.query(sql, [de_nombre, de_descripcion || ''], (err, result) => {
        if (err) res.status(500).send(err);
        else res.json({ co_formulario: result.insertId, message: 'Formulario creado' });
    });
});

// ==========================================
// RUTAS PARA EL BUILDER (DISEÑADOR)
// ==========================================

// GET: Obtener estructura (campos asignados) de un formulario
app.get('/api/forms/:id/structure', (req, res) => {
    const idForm = req.params.id;
    
    // 1. Obtener los campos del formulario
    const queryCampos = `
        SELECT C.*, T.de_tipo_control, E.nu_orden, E.fg_permanente 
        FROM FOR_Formulario_Estructura E
        JOIN FOR_Campo C ON E.co_campo = C.co_campo
        JOIN FOR_Tipo_Control T ON C.co_tipo_control = T.co_tipo_control
        WHERE E.co_formulario = ? ORDER BY E.nu_orden`;
    
    db.query(queryCampos, [idForm], (err, campos) => {
        if (err) return res.status(500).send(err);
        
        // 2. Obtener TODAS las opciones de la base de datos
        db.query('SELECT * FROM FOR_Campo_Opcion ORDER BY nu_orden', (err, opciones) => {
            if (err) return res.status(500).send(err);

            // 3. Unir: A cada campo le inyectamos sus opciones
            const respuesta = campos.map(campo => {
                return {
                    ...campo,
                    // Filtramos las opciones que pertenecen a este campo
                    opciones: opciones.filter(opt => opt.co_campo === campo.co_campo)
                };
            });
            
            res.json(respuesta);
        });
    });
});

// POST: Guardar estructura (orden y permanencia) del builder
// RUTA PARA GUARDAR LA ESTRUCTURA DEL BUILDER
app.post('/api/forms/:id/structure', (req, res) => {
    const idForm = req.params.id;
    const campos = req.body.campos; // Angular envía { campos: [...] }

    // 1. Limpiar la estructura anterior
    db.query('DELETE FROM FOR_Formulario_Estructura WHERE co_formulario = ?', [idForm], (err) => {
        if (err) return res.status(500).send(err);

        if (!campos || campos.length === 0) return res.json({ success: true });

        // 2. Insertar la nueva estructura (orden y permanencia)
        // El orden de los valores debe coincidir con las columnas de tu tabla
        const values = campos.map(c => [idForm, c.co_campo, c.nu_orden, c.fg_permanente]);
        const sql = 'INSERT INTO FOR_Formulario_Estructura (co_formulario, co_campo, nu_orden, fg_permanente) VALUES ?';
        
        db.query(sql, [values], (err) => {
            if (err) {
                console.error("Error al insertar estructura:", err);
                res.status(500).send(err);
            } else {
                res.json({ success: true });
            }
        });
    });
});

app.get('/api/forms/:id/structure', (req, res) => {
    const idForm = req.params.id;
    // 1. Obtenemos los campos de la estructura
    const queryCampos = `
        SELECT C.*, T.de_tipo_control, E.nu_orden, E.fg_permanente 
        FROM FOR_Formulario_Estructura E
        JOIN FOR_Campo C ON E.co_campo = C.co_campo
        JOIN FOR_Tipo_Control T ON C.co_tipo_control = T.co_tipo_control
        WHERE E.co_formulario = ? ORDER BY E.nu_orden`;
    
    db.query(queryCampos, [idForm], (err, campos) => {
        if (err) return res.status(500).send(err);
        
        // 2. Obtenemos todas las opciones de la base de datos
        db.query('SELECT * FROM FOR_Campo_Opcion ORDER BY nu_orden', (err, opciones) => {
            if (err) return res.status(500).send(err);

            // 3. Mapeamos: A cada campo le pegamos sus opciones correspondientes
            const estructuraConOpciones = campos.map(campo => {
                return {
                    ...campo,
                    opciones: opciones.filter(opt => opt.co_campo === campo.co_campo)
                };
            });
            
            res.json(estructuraConOpciones);
        });
    });
});

// ELIMINAR CAMPO MAESTRO
app.delete('/api/campos-maestros/:id', (req, res) => {
    const idCampo = req.params.id;

    // 1. Borrar de la estructura de cualquier formulario donde se use
    db.query('DELETE FROM FOR_Formulario_Estructura WHERE co_campo = ?', [idCampo], (err) => {
        if (err) return res.status(500).send(err);

        // 2. Borrar las opciones del campo
        db.query('DELETE FROM FOR_Campo_Opcion WHERE co_campo = ?', [idCampo], (err) => {
            if (err) return res.status(500).send(err);

            // 3. Borrar el campo maestro
            db.query('DELETE FROM FOR_Campo WHERE co_campo = ?', [idCampo], (err) => {
                if (err) return res.status(500).send(err);
                res.json({ success: true, message: 'Campo eliminado globalmente' });
            });
        });
    });
});

// GET: Todos los campos maestros (la bolsa de campos)
app.get('/api/campos-maestros', (req, res) => {
    const sql = `SELECT C.*, T.de_tipo_control FROM FOR_Campo C 
                 JOIN FOR_Tipo_Control T ON C.co_tipo_control = T.co_tipo_control`;
    db.query(sql, (err, results) => {
        if (err) res.status(500).send(err);
        else res.json(results);
    });
});

// POST: Crear un nuevo campo maestro
app.post('/api/campos-maestros', (req, res) => {
    const { de_label, co_tipo_control, opciones, de_api_fuente, de_api_filtro } = req.body; 

    const sqlCampo = 'INSERT INTO FOR_Campo (de_label, co_tipo_control, de_api_fuente, de_api_filtro) VALUES (?, ?, ?, ?)';
    db.query(sqlCampo, [de_label, co_tipo_control, de_api_fuente || null, de_api_filtro || null], (err, result) => {
        if (err) return res.status(500).send(err);
        
        const co_campo = result.insertId;

        // Si tiene opciones manuales (para Radio/Select)
        if (opciones && opciones.length > 0) {
            const sqlOpciones = 'INSERT INTO FOR_Campo_Opcion (co_campo, de_valor, de_etiqueta, nu_orden) VALUES ?';
            const valuesOpc = opciones.map((o, idx) => [co_campo, o.valor, o.etiqueta, idx + 1]);
            db.query(sqlOpciones, [valuesOpc], (errOpc) => {
                if (errOpc) return res.status(500).send(errOpc);
                res.json({ co_campo });
            });
        } else {
            res.json({ co_campo });
        }
    });
});

// ==========================================
// RUTAS PARA LLENAR DATA (EJECUCIÓN)
// ==========================================

// POST: Crear cabecera de la Ficha
app.post('/api/fichas', (req, res) => {
    const { co_cia, co_formulario, co_usuario_red } = req.body;
    const sql = `INSERT INTO FIC_Ficha_Dinamica (co_cia, co_formulario, co_usuario_red) VALUES (?, ?, ?)`;
    db.query(sql, [co_cia || '01', co_formulario, co_usuario_red], (err, result) => {
        if (err) res.status(500).send(err);
        else res.json({ co_ficha: result.insertId });
    });
});

// POST: Guardar valores reales de la ficha
app.post('/api/fichas/valores', (req, res) => {
    const { co_ficha, valores } = req.body; 
    const sql = `INSERT INTO FIC_Ficha_Valor (co_ficha, co_campo, de_valor_texto) VALUES ?`;
    const valuesArray = valores.map(v => [co_ficha, v.co_campo, String(v.valor)]);
    
    db.query(sql, [valuesArray], (err, result) => {
        if (err) res.status(500).send(err);
        else res.json({ success: true });
    });
});

// GET: Ver datos llenados agrupados
app.get('/api/forms/:id/data', (req, res) => {
    const sql = `
        SELECT f.co_ficha, f.fe_registro, f.co_usuario_red, c.de_label, v.de_valor_texto
        FROM FIC_Ficha_Dinamica f
        JOIN FIC_Ficha_Valor v ON f.co_ficha = v.co_ficha
        JOIN FOR_Campo c ON v.co_campo = c.co_campo
        WHERE f.co_formulario = ?
        ORDER BY f.co_ficha DESC`;
    db.query(sql, [req.params.id], (err, results) => {
        if (err) res.status(500).send(err);
        else res.json(results);
    });
});


app.get('/api/tipos-control', (req, res) => {
    db.query('SELECT * FROM FOR_Tipo_Control', (err, results) => {
        res.json(results);
    });
});



app.listen(3000, () => console.log('Backend corriendo en http://localhost:3000'));

*/

const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
app.use(cors());
app.use(bodyParser.json());

// CONFIGURACIÓN DE POOL (Sustituye a createConnection)
const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'formulario',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0
});

// Probar conexión inicial
db.getConnection((err, conn) => {
    if (err) console.error('Error conectando a MySQL:', err);
    else {
        console.log('Conectado a MySQL via Pool');
        conn.release(); // Importante soltar la conexión inicial
    }
});

// Middleware para verificar si el pool emite errores
db.on('error', (err) => {
    console.error('Error inesperado en el Pool de MySQL:', err);
    if (err.code === 'PROTOCOL_CONNECTION_LOST') {
        console.log('Re-estableciendo conexión perdida...');
    }
});

// ==========================================
// RUTAS (He limpiado las duplicadas)
// ==========================================

app.get('/api/forms', (req, res) => {
    db.query('SELECT * FROM FOR_Formulario', (err, results) => {
        if (err) return res.status(500).json({ error: 'DB_ERROR', details: err });
        res.json(results);
    });
});

app.post('/api/forms', (req, res) => {
    const { de_nombre, de_descripcion } = req.body;
    const sql = 'INSERT INTO FOR_Formulario (de_nombre, de_descripcion) VALUES (?, ?)';
    db.query(sql, [de_nombre, de_descripcion || ''], (err, result) => {
        if (err) return res.status(500).json({ error: 'DB_ERROR', details: err });
        res.json({ co_formulario: result.insertId, message: 'Formulario creado' });
    });
});

app.delete('/api/campos-maestros/:id', (req, res) => {
    const idCampo = req.params.id;
    db.query('DELETE FROM FOR_Formulario_Estructura WHERE co_campo = ?', [idCampo], (err) => {
        if (err) return res.status(500).json({ error: 'DB_ERROR' });
        db.query('DELETE FROM FOR_Campo_Opcion WHERE co_campo = ?', [idCampo], (err) => {
            if (err) return res.status(500).json({ error: 'DB_ERROR' });
            db.query('DELETE FROM FOR_Campo WHERE co_campo = ?', [idCampo], (err) => {
                if (err) return res.status(500).json({ error: 'DB_ERROR' });
                res.json({ success: true });
            });
        });
    });
});

app.get('/api/categorias', (req, res) => {
    db.query('SELECT * FROM FOR_Categoria', (err, results) => {
        if (err) res.status(500).send(err);
        else res.json(results);
    });
});

app.post('/api/categorias', (req, res) => {
    const { de_categoria } = req.body;
    db.query('INSERT INTO FOR_Categoria (de_categoria) VALUES (?)', [de_categoria], (err, result) => {
        if (err) res.status(500).send(err);
        else res.json({ co_categoria: result.insertId });
    });
});

app.get('/api/campos-maestros', (req, res) => {
    const co_categoria = req.query.co_categoria;
    let sql = `SELECT C.*, T.de_tipo_control FROM FOR_Campo C 
               JOIN FOR_Tipo_Control T ON C.co_tipo_control = T.co_tipo_control`;
    
    const params = [];
    if (co_categoria) {
        sql += ` WHERE C.co_categoria = ?`;
        params.push(co_categoria);
    }

    db.query(sql, params, (err, results) => {
        if (err) res.status(500).send(err);
        else res.json(results);
    });
});

app.post('/api/campos-maestros', (req, res) => {
    // 1. Extraemos los datos del body, incluyendo co_categoria
    const { 
        de_label, 
        co_tipo_control, 
        co_categoria, // <--- Nueva columna para categorías
        opciones, 
        de_api_fuente, 
        de_api_filtro, 
        de_json_valor, 
        de_json_etiqueta 
    } = req.body; 

    // 2. SQL de inserción en FOR_Campo (Asegúrate que las columnas coincidan con tu tabla)
    const sqlCampo = `
        INSERT INTO FOR_Campo (
            de_label, 
            co_tipo_control, 
            co_categoria, 
            de_api_fuente, 
            de_api_filtro, 
            de_json_valor, 
            de_json_etiqueta
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`;

    // 3. Preparamos los valores, asegurando NULL para los campos opcionales
    const valuesCampo = [
        de_label, 
        co_tipo_control, 
        co_categoria || null, // Si no viene categoría, se guarda como NULL (Global)
        de_api_fuente || null, 
        de_api_filtro || null, 
        de_json_valor || null, 
        de_json_etiqueta || null
    ];

    db.query(sqlCampo, valuesCampo, (err, result) => {
        if (err) {
            console.error("Error al insertar en FOR_Campo:", err);
            return res.status(500).json({ error: 'DB_ERROR', details: err.message });
        }
        
        const co_campo = result.insertId;

        // 4. Si el campo es manual (tiene opciones en el array y NO es de API)
        if (opciones && opciones.length > 0 && !de_api_fuente) {
            
            const sqlOpciones = 'INSERT INTO FOR_Campo_Opcion (co_campo, de_valor, de_etiqueta, nu_orden) VALUES ?';
            
            // Mapeamos el array de opciones para la inserción masiva de MySQL
            const valuesOpc = opciones.map((o, idx) => [
                co_campo, 
                o.valor, 
                o.etiqueta, 
                idx + 1
            ]);

            db.query(sqlOpciones, [valuesOpc], (errOpc) => {
                if (errOpc) {
                    console.error("Error al insertar en FOR_Campo_Opcion:", errOpc);
                    return res.status(500).json({ error: 'DB_ERROR', details: errOpc.message });
                }
                
                // Respuesta exitosa con opciones
                res.json({ 
                    success: true, 
                    co_campo: co_campo, 
                    message: 'Campo maestro y opciones creados correctamente' 
                });
            });

        } else {
            // 5. Respuesta exitosa para campos sin opciones (o dinámicos de API)
            res.json({ 
                success: true, 
                co_campo: co_campo, 
                message: 'Campo maestro creado correctamente' 
            });
        }
    });
});

app.post('/api/fichas', (req, res) => {
    const { co_cia, co_formulario, co_usuario_red } = req.body;
    const sql = `INSERT INTO FIC_Ficha_Dinamica (co_cia, co_formulario, co_usuario_red) VALUES (?, ?, ?)`;
    db.query(sql, [co_cia || '01', co_formulario, co_usuario_red], (err, result) => {
        if (err) res.status(500).json({ error: 'DB_ERROR' });
        else res.json({ co_ficha: result.insertId });
    });
});

app.post('/api/fichas/valores', (req, res) => {
    const { co_ficha, valores } = req.body; 
    const sql = `INSERT INTO FIC_Ficha_Valor (co_ficha, co_campo, de_valor_texto) VALUES ?`;
    const valuesArray = valores.map(v => [co_ficha, v.co_campo, String(v.valor)]);
    db.query(sql, [valuesArray], (err) => {
        if (err) res.status(500).json({ error: 'DB_ERROR' });
        else res.json({ success: true });
    });
});

app.get('/api/forms/:id/data', (req, res) => {
    const sql = `
        SELECT f.co_ficha, f.fe_registro, f.co_usuario_red, c.de_label, v.de_valor_texto
        FROM FIC_Ficha_Dinamica f
        JOIN FIC_Ficha_Valor v ON f.co_ficha = v.co_ficha
        JOIN FOR_Campo c ON v.co_campo = c.co_campo
        WHERE f.co_formulario = ?
        ORDER BY f.co_ficha DESC`;
    db.query(sql, [req.params.id], (err, results) => {
        if (err) res.status(500).json({ error: 'DB_ERROR' });
        else res.json(results);
    });
});

app.patch('/api/forms/:id/category', (req, res) => {
    const idForm = req.params.id;
    const { co_categoria } = req.body;
    
    const sql = 'UPDATE FOR_Formulario SET co_categoria = ? WHERE co_formulario = ?';
    db.query(sql, [co_categoria, idForm], (err) => {
        if (err) return res.status(500).json({ error: 'DB_ERROR' });
        res.json({ success: true, message: 'Categoría del formulario actualizada' });
    });
});

app.delete('/api/forms/:id', (req, res) => {
    const idForm = req.params.id;

    // 1. Eliminamos primero la estructura (el mapeo de campos)
    db.query('DELETE FROM FOR_Formulario_Estructura WHERE co_formulario = ?', [idForm], (err) => {
        if (err) return res.status(500).json({ error: 'DB_ERROR_ESTRUCTURA' });

        // 2. Ahora eliminamos el formulario
        db.query('DELETE FROM FOR_Formulario WHERE co_formulario = ?', [idForm], (err) => {
            if (err) return res.status(500).json({ error: 'DB_ERROR_FORM' });
            res.json({ success: true, message: 'Formulario eliminado' });
        });
    });
});

app.get('/api/tipos-control', (req, res) => {
    db.query('SELECT * FROM FOR_Tipo_Control', (err, results) => {
        if (err) res.status(500).json({ error: 'DB_ERROR' });
        else res.json(results);
    });
});

// GET: Obtener estructura (Corregido para incluir nu_ancho)
app.get('/api/forms/:id/structure', (req, res) => {
    const idForm = req.params.id;
    
    // 1. Agregamos E.nu_ancho al SELECT
    const queryCampos = `
        SELECT C.*, T.de_tipo_control, E.nu_orden, E.fg_permanente, E.nu_ancho 
        FROM FOR_Formulario_Estructura E
        JOIN FOR_Campo C ON E.co_campo = C.co_campo
        JOIN FOR_Tipo_Control T ON C.co_tipo_control = T.co_tipo_control
        WHERE E.co_formulario = ? ORDER BY E.nu_orden`;
    
    db.query(queryCampos, [idForm], (err, campos) => {
        if (err) return res.status(500).json({ error: 'DB_ERROR_FETCH_FIELDS' });
        
        db.query('SELECT * FROM FOR_Campo_Opcion ORDER BY nu_orden', (err, opciones) => {
            if (err) return res.status(500).json({ error: 'DB_ERROR_FETCH_OPTIONS' });

            const respuesta = campos.map(campo => ({
                ...campo,
                // Aseguramos que nu_ancho no sea null para el frontend
                nu_ancho: campo.nu_ancho || 12, 
                opciones: opciones.filter(opt => opt.co_campo === campo.co_campo)
            }));
            
            res.json(respuesta);
        });
    });
});

// POST: Guardar estructura (Corregido para insertar nu_ancho)
app.post('/api/forms/:id/structure', (req, res) => {
    const idForm = req.params.id;
    const campos = req.body.campos;

    db.query('DELETE FROM FOR_Formulario_Estructura WHERE co_formulario = ?', [idForm], (err) => {
        if (err) return res.status(500).json({ error: 'DB_ERROR_DELETE' });

        if (!campos || campos.length === 0) return res.json({ success: true });

        // IMPORTANTE: Mapear 5 valores (co_formulario, co_campo, nu_orden, fg_permanente, nu_ancho)
        const values = campos.map(c => [
            idForm, 
            c.co_campo, 
            c.nu_orden, 
            c.fg_permanente ? 1 : 0, 
            c.nu_ancho || 12 // <-- ENVIAR ANCHO A LA BD
        ]);

        const sql = 'INSERT INTO FOR_Formulario_Estructura (co_formulario, co_campo, nu_orden, fg_permanente, nu_ancho) VALUES ?';
        
        db.query(sql, [values], (err) => {
            if (err) {
                console.error("Error al insertar estructura:", err);
                res.status(500).json({ error: 'DB_ERROR_INSERT', details: err });
            } else {
                res.json({ success: true });
            }
        });
    });
});


// Middleware para rutas no encontradas
app.use((req, res) => {
    res.status(404).send("Ruta no encontrada");
});

app.listen(3000, () => console.log('Backend corriendo en http://localhost:3000'));