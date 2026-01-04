let editingTableName = null;
let editingRowIndex = null;
let queryHistory = [];

function openModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

function addToHistory(query, resultCount, resultData) {
    const timestamp = new Date().toLocaleTimeString('fr-FR');
    queryHistory.unshift({ query, resultCount, timestamp, resultData: resultData || [] });
    
    if (queryHistory.length > 50) {
        queryHistory.pop();
    }
    
    updateHistoryDisplay();
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function updateHistoryDisplay() {
    const historyList = document.getElementById('history-list');
    historyList.innerHTML = '';
    
    queryHistory.forEach((item, index) => {
        const li = document.createElement('li');
        li.className = 'history-item';
        li.style.cursor = 'pointer';
        
        const hasResult = item.resultData && item.resultData.length > 0;
        const preview = hasResult ? `${item.resultData.length} tuple(s)` : 'Vide';
        const queryText = escapeHtml(item.query.substring(0, 35) + (item.query.length > 35 ? '...' : ''));
        
        li.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;">
                <div>
                    <strong style="font-size: 0.75rem; color: #64748b;">${item.timestamp}</strong><br>
                    <code style="font-size: 0.75rem;">${queryText}</code><br>
                    <span style="font-size: 0.7rem; color: #94a3b8;">${preview}</span>
                </div>
                <button class="small-btn" style="flex-shrink: 0;" onclick="event.stopPropagation(); loadHistoryResult(${index})">Voir</button>
            </div>
        `;
        
        li.onclick = () => {
            loadHistoryResult(index);
        };
        
        historyList.appendChild(li);
    });
}

function loadHistoryResult(index) {
    const item = queryHistory[index];
    if (!item) return;
    
    queryInput.value = item.query;
    
    if (item.resultData && item.resultData.length > 0) {
        const isSimpleTable = DB[item.query];
        resultOutput.innerHTML = renderTable(item.resultData, isSimpleTable ? item.query : null);
        resultCount.textContent = `${item.resultData.length} tuple(s) trouvé(s)`;
    } else {
        resultOutput.innerHTML = `<p style="padding:1rem; text-align:center; color:#64748b;">Relation vide (0 tuples)</p>`;
        resultCount.textContent = '0 tuple(s) trouvé(s)';
    }
    
    resultOutput.style.opacity = '0.5';
    setTimeout(() => resultOutput.style.opacity = '1', 100);
}

function clearHistory() {
    if (confirm('Êtes-vous sûr de vouloir effacer tout l\'historique ?')) {
        queryHistory = [];
        updateHistoryDisplay();
        showToast('Historique effacé', 'success');
    }
}

const DB = {};

const EXAMPLES = {
    Etudiant: {
        columns: ['id', 'nom', 'age', 'ville'],
        data: [
            { id: 1, nom: 'Alice', age: 20, ville: 'Paris' },
            { id: 2, nom: 'Bob', age: 22, ville: 'Lyon' },
            { id: 3, nom: 'Charlie', age: 21, ville: 'Paris' },
            { id: 4, nom: 'David', age: 23, ville: 'Marseille' },
            { id: 5, nom: 'Eve', age: 19, ville: 'Lyon' }
        ]
    },
    Cours: {
        columns: ['code', 'titre', 'cred'],
        data: [
            { code: 'CS101', titre: 'Intro Algo', cred: 3 },
            { code: 'MATH202', titre: 'Stats', cred: 4 },
            { code: 'PHY101', titre: 'Physique 1', cred: 3 }
        ]
    },
    Inscription: {
        columns: ['etud_id', 'cours_code', 'note', 'annee'],
        data: [
            { etud_id: 1, cours_code: 'CS101', note: 15.5, annee: 2023 },
            { etud_id: 1, cours_code: 'MATH202', note: 14.0, annee: 2023 },
            { etud_id: 2, cours_code: 'CS101', note: 12.0, annee: 2023 },
            { etud_id: 3, cours_code: 'PHY101', note: 16.5, annee: 2022 },
            { etud_id: 4, cours_code: 'MATH202', note: 10.0, annee: 2023 }
        ]
    }
};

function cloneTable(table) {
    return table.map(row => ({ ...row }));
}

function select(table, conditionStr) {
    try {
        const cleanCond = conditionStr.replace(/AND/g, '&&').replace(/OR/g, '||');
        
        const tester = new Function('row', `
            with(row) {
                try {
                    return (${cleanCond});
                } catch(e) { return false; }
            }
        `);

        return table.filter(row => {
            return tester(row);
        });
    } catch (e) {
        throw new Error(`Erreur de syntaxe dans la condition : ${conditionStr}`);
    }
}

function project(table, columnsStr) {
    const cols = columnsStr.split(',').map(c => c.trim());
    if (cols.length === 0) return table;
    
    const firstRowKeys = Object.keys(table[0] || {});
    const unknownCols = cols.filter(c => !firstRowKeys.includes(c));
    if (unknownCols.length > 0) {
        console.warn("Colonnes inconnues ignorées:", unknownCols);
    }

    const seen = new Set();
    const result = [];

    for (const row of table) {
        const newRow = {};
        let valid = true;
        cols.forEach(col => {
            if (row.hasOwnProperty(col)) newRow[col] = row[col];
        });
        
        const key = JSON.stringify(newRow);
        if (!seen.has(key)) {
            seen.add(key);
            result.push(newRow);
        }
    }
    return result;
}

function naturalJoin(t1, t2) {
    if (!t1.length || !t2.length) return [];

    const cols1 = Object.keys(t1[0]);
    const cols2 = Object.keys(t2[0]);
    const commonCols = cols1.filter(c => cols2.includes(c));

    const result = [];
    
    for (const r1 of t1) {
        for (const r2 of t2) {
            let match = true;
            for (const col of commonCols) {
                if (r1[col] !== r2[col]) {
                    match = false;
                    break;
                }
            }

            if (match) {
                const newRow = { ...r1, ...r2 };
                result.push(newRow);
            }
        }
    }
    return result;
}

function union(t1, t2) {
    const combined = [...t1, ...t2];
    const unique = new Set();
    const result = [];
    combined.forEach(row => {
        const key = JSON.stringify(row);
        if (!unique.has(key)) {
            unique.add(key);
            result.push(row);
        }
    });
    return result;
}

function difference(t1, t2) {
    const keys2 = new Set(t2.map(row => JSON.stringify(row)));
    return t1.filter(row => !keys2.has(JSON.stringify(row)));
}

function rename(table, newName) {
    return table;
}

function executeRA(expr) {
    expr = expr.trim();
    if (!expr) return null;

    if (DB[expr]) {
        return cloneTable(DB[expr]);
    }
    
    function findMainOp(str, opSymbols) {
        let level = 0;
        for (let i = 0; i < str.length; i++) {
            if (str[i] === '(') level++;
            else if (str[i] === ')') level--;
            else if (level === 0) {
                for (const op of opSymbols) {
                    if (str.substr(i, op.length) === op) {
                        return { op: op, index: i };
                    }
                }
            }
        }
        return null;
    }

    const op1 = findMainOp(expr, [' ∪ ', ' - ', ' ⨝ ']);
    if (op1) {
        const left = executeRA(expr.substring(0, op1.index).trim());
        const right = executeRA(expr.substring(op1.index + op1.op.length).trim());
        
        if (op1.op === ' ∪ ') {
            const validation = validateSchemaCompatibility('union', left, right);
            if (!validation.valid) throw new Error(validation.message);
            return union(left, right);
        }
        if (op1.op === ' - ') {
            const validation = validateSchemaCompatibility('difference', left, right);
            if (!validation.valid) throw new Error(validation.message);
            return difference(left, right);
        }
        if (op1.op === ' ⨝ ') {
            const validation = validateSchemaCompatibility('join', left, right);
            if (!validation.valid) throw new Error(validation.message);
            return naturalJoin(left, right);
        }
    }

    const unaryOps = ['π', 'σ', 'ρ', 'Project', 'Select', 'Rename'];
    let matchedOp = null;
    let opStart = -1;

    for(const op of unaryOps) {
        if (expr.startsWith(op + '[') || expr.startsWith(op + ' ')) {
            matchedOp = op;
            opStart = 0;
            break;
        }
    }

    if (matchedOp) {
        let argsStart = expr.indexOf('[');
        if (argsStart === -1 && expr.length > matchedOp.length && expr[matchedOp.length] === ' ') argsStart = matchedOp.length;
        
        let argsEnd = expr.indexOf(']');
        
        if (argsStart === -1 || argsEnd === -1) {
            throw new Error("Syntaxe invalide pour l'opérateur " + matchedOp + ". Attendu: Op[arg](Relation)");
        }

        const args = expr.substring(argsStart + 1, argsEnd).trim();
        
        const subExprStart = argsEnd + 1;
        if (subExprStart >= expr.length || expr[subExprStart] !== '(') {
            throw new Error("Parenthèse ouvrante manquante après l'opérateur " + matchedOp);
        }
        
        let level = 0;
        let subExprEnd = -1;
        for(let i = subExprStart; i < expr.length; i++) {
            if(expr[i] === '(') level++;
            if(expr[i] === ')') level--;
            if(level === 0) {
                subExprEnd = i;
                break;
            }
        }
        
        if (subExprEnd === -1) throw new Error("Parenthèse fermante manquante");

        const subExpr = expr.substring(subExprStart + 1, subExprEnd).trim();
        const subTable = executeRA(subExpr);

        if (matchedOp === 'σ' || matchedOp === 'Select') return select(subTable, args);
        if (matchedOp === 'π' || matchedOp === 'Project') {
            if (subTable.length > 0) {
                const cols = args.split(',').map(c => c.trim());
                const availableCols = Object.keys(subTable[0]);
                const invalidCols = cols.filter(c => !availableCols.includes(c));
                if (invalidCols.length > 0) {
                    throw new Error(`Colonnes invalides : ${invalidCols.join(', ')}. Colonnes disponibles : ${availableCols.join(', ')}`);
                }
            }
            return project(subTable, args);
        }
        if (matchedOp === 'ρ' || matchedOp === 'Rename') return rename(subTable, args);
    }

    if (expr.startsWith('(') && expr.endsWith(')')) {
        return executeRA(expr.substring(1, expr.length - 1));
    }

    throw new Error("Expression inconnue ou invalide : " + expr);
}

const schemaList = document.getElementById('schema-list');
const queryInput = document.getElementById('query-input');
const resultOutput = document.getElementById('result-output');
const resultCount = document.getElementById('result-count');

function refreshSidebar() {
    schemaList.innerHTML = '';
    for (const [tableName, data] of Object.entries(DB)) {
        const li = document.createElement('li');
        li.className = 'schema-item editable';
        const cols = data.length > 0 ? Object.keys(data[0]).join(', ') : 'vide';
        li.innerHTML = `
            <div class="schema-item-text" onclick="queryInput.value='${tableName}'; runQuery();">
                <div class="schema-name">${tableName}</div>
                <div class="schema-cols">${cols}</div>
            </div>
            <div class="schema-item-actions">
                <button class="small-btn" onclick="openAddTupleModal('${tableName}')">+ Tuple</button>
                <button class="small-btn" onclick="deleteTable('${tableName}')" style="background-color:#fee2e2; color:#dc2626;">Suppr</button>
            </div>
        `;
        schemaList.appendChild(li);
    }
    updateBuilderRelations();
}

function initSidebar() {
    refreshSidebar();
    updateExportButtons();
}

function insertSymbol(symbol) {
    const start = queryInput.selectionStart;
    const end = queryInput.selectionEnd;
    const text = queryInput.value;
    const before = text.substring(0, start);
    const after = text.substring(end, text.length);
    
    queryInput.value = before + symbol + after;
    queryInput.selectionStart = queryInput.selectionEnd = start + symbol.length;
    queryInput.focus();
}

function clearInput() {
    queryInput.value = '';
    queryInput.focus();
}

function openAddTableModal() {
    document.getElementById('tableName').value = '';
    document.getElementById('tableColumns').value = '';
    openModal('addTableModal');
}

function createTable() {
    const tableName = document.getElementById('tableName').value.trim();
    const columnsStr = document.getElementById('tableColumns').value.trim();

    if (!tableName) {
        showToast('Le nom de la relation est requis', 'error');
        return;
    }

    if (!columnsStr) {
        showToast('Au moins une colonne est requise', 'error');
        return;
    }

    if (DB[tableName]) {
        showToast(`La relation "${tableName}" existe déjà`, 'error');
        return;
    }

    const columns = columnsStr.split(',').map(c => c.trim());
    const emptyRow = {};
    columns.forEach(col => emptyRow[col] = '');
    
    DB[tableName] = [emptyRow];
    
    closeModal('addTableModal');
    refreshSidebar();
    openAddTupleModal(tableName);
    showToast(`Relation "${tableName}" créée. Ajoutez maintenant des données.`, 'success');
}

function deleteTable(tableName) {
    if (confirm(`Êtes-vous sûr de vouloir supprimer la relation "${tableName}" ?`)) {
        delete DB[tableName];
        refreshSidebar();
        resultOutput.innerHTML = '<div class="empty-state"><p>Relation supprimée</p></div>';
        resultCount.textContent = '';
        showToast(`Relation "${tableName}" supprimée`, 'success');
    }
}

function openAddTupleModal(tableName) {
    editingTableName = tableName;
    editingRowIndex = null;
    document.getElementById('addTupleTableName').textContent = tableName;
    
    const columns = DB[tableName].length > 0 ? Object.keys(DB[tableName][0]) : [];
    
    let formHtml = '';
    if (columns.length === 0) {
        formHtml = '<p style="color:#ef4444;">Cette relation n\'a pas de colonnes. Veuillez en ajouter d\'abord.</p>';
    } else {
        columns.forEach(col => {
            formHtml += `
                <div class="form-group">
                    <label>${col}:</label>
                    <input type="text" id="field_${col}" placeholder="${col}">
                </div>
            `;
        });
    }
    
    document.getElementById('addTupleForm').innerHTML = formHtml;
    openModal('addTupleModal');
}

function saveTuple() {
    const tableName = editingTableName;
    const columns = Object.keys(DB[tableName][0] || {});
    const newRow = {};
    
    let valid = true;
    columns.forEach(col => {
        const value = document.getElementById(`field_${col}`).value;
        newRow[col] = isNaN(value) ? value : (value === '' ? '' : parseFloat(value) || value);
    });
    
    const isFirstTuple = DB[tableName].length === 1 && Object.values(DB[tableName][0]).every(v => v === '');
    
    if (isFirstTuple) {
        DB[tableName][0] = newRow;
    } else {
        DB[tableName].push(newRow);
    }
    
    closeModal('addTupleModal');
    refreshSidebar();
    queryInput.value = editingTableName;
    runQuery();
    showToast('Tuple ajouté avec succès', 'success');
}

function openEditTupleModal(tableName, rowIndex) {
    editingTableName = tableName;
    editingRowIndex = rowIndex;
    document.getElementById('editTupleTableName').textContent = tableName;
    
    const row = DB[tableName][rowIndex];
    const columns = Object.keys(row);
    
    let formHtml = '';
    columns.forEach(col => {
        const escapedValue = String(row[col] || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
        formHtml += `
            <div class="form-group">
                <label>${col}:</label>
                <input type="text" id="field_${col}" value="${escapedValue}">
            </div>
        `;
    });
    
    document.getElementById('editTupleForm').innerHTML = formHtml;
    openModal('editTupleModal');
}

function updateTuple() {
    const tableName = editingTableName;
    const rowIndex = editingRowIndex;
    const columns = Object.keys(DB[tableName][rowIndex]);
    
    columns.forEach(col => {
        const value = document.getElementById(`field_${col}`).value;
        DB[tableName][rowIndex][col] = isNaN(value) ? value : (value === '' ? '' : parseFloat(value) || value);
    });
    
    closeModal('editTupleModal');
    queryInput.value = editingTableName;
    runQuery();
    showToast('Tuple modifié avec succès', 'success');
}

function deleteTuple(tableName, rowIndex) {
    if (confirm('Êtes-vous sûr de vouloir supprimer ce tuple ?')) {
        DB[tableName].splice(rowIndex, 1);
        queryInput.value = tableName;
        runQuery();
        showToast('Tuple supprimé', 'success');
    }
}

function renderTable(data, tableName = null) {
    if (!data || data.length === 0) {
        let html = '<p style="padding:1rem; text-align:center; color:#64748b;">Relation vide (0 tuples)</p>';
        if (tableName && DB[tableName]) {
            html += `<div style="padding:1rem; text-align:center;">
                <button class="btn primary" onclick="openAddTupleModal('${tableName}')">+ Ajouter un tuple</button>
            </div>`;
        }
        return html;
    }

    const headers = Object.keys(data[0]);
    let html = '<table><thead><tr>';
    headers.forEach(h => html += `<th>${h}</th>`);
    if (tableName && DB[tableName]) html += '<th style="width:120px;">Actions</th>';
    html += '</tr></thead><tbody>';

    data.forEach((row, idx) => {
        html += '<tr>';
        headers.forEach(h => {
            const cellContent = row[h] !== undefined ? row[h] : '';
            html += `<td class="inline-edit">${cellContent}</td>`;
        });
        if (tableName && DB[tableName]) {
            html += `<td>
                <button class="small-btn" onclick="openEditTupleModal('${tableName}', ${idx})">Éditer</button>
                <button class="delete-btn" onclick="deleteTuple('${tableName}', ${idx})">Suppr</button>
            </td>`;
        }
        html += '</tr>';
    });
    html += '</tbody></table>';
    return html;
}

function runQuery() {
    const expr = queryInput.value.trim();
    if (!expr) {
        showToast("Veuillez entrer une requête.", "info");
        return;
    }

    try {
        const startTime = performance.now();
        const result = executeRA(expr);
        const endTime = performance.now();

        const isSimpleTable = DB[expr];
        resultOutput.innerHTML = renderTable(result, isSimpleTable ? expr : null);
        
        const count = result ? result.length : 0;
        resultCount.textContent = `${count} tuple(s) trouvé(s) (${(endTime - startTime).toFixed(2)}ms)`;
        
        addToHistory(expr, count, result);
        
        updateExportButtons();
        
        resultOutput.style.opacity = '0.5';
        setTimeout(() => resultOutput.style.opacity = '1', 100);

    } catch (err) {
        console.error(err);
        resultOutput.innerHTML = `
            <div style="padding:1rem; color:var(--error-color); display:flex; flex-direction:column; align-items:center;">
                <strong>Erreur de syntaxe ou d'exécution</strong>
                <span style="font-size:0.9rem; margin-top:5px;">${err.message}</span>
            </div>
        `;
        resultCount.textContent = "Erreur";
        showToast(err.message, "error");
        updateExportButtons();
    }
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(100%)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

queryInput.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        runQuery();
    }
});

function openExamplesModal() {
    let html = '<div style="display: grid; gap: 1rem;">';
    
    for (const [name, example] of Object.entries(EXAMPLES)) {
        html += `
            <div style="border: 1px solid var(--border-color); border-radius: 6px; padding: 1rem;">
                <h3 style="color: var(--primary-color); margin-bottom: 0.5rem;">${name}</h3>
                <p style="font-size: 0.85rem; color: #64748b; margin-bottom: 0.75rem;">
                    Colonnes: <code>${example.columns.join(', ')}</code>
                </p>
                <div style="max-height: 150px; overflow-y: auto; margin-bottom: 0.75rem; background-color: #f8fafc; border-radius: 4px; padding: 0.5rem;">
                    <table style="width: 100%; font-size: 0.8rem;">
                        <thead>
                            <tr>
                                ${example.columns.map(col => `<th style="text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">${col}</th>`).join('')}
                            </tr>
                        </thead>
                        <tbody>
                            ${example.data.map(row => `
                                <tr>
                                    ${example.columns.map(col => `<td style="text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">${row[col]}</td>`).join('')}
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
                <button class="btn primary" style="width: 100%;" onclick="loadExample('${name}')">Charger cet exemple</button>
            </div>
        `;
    }
    
    html += '</div>';
    document.getElementById('examplesContent').innerHTML = html;
    openModal('examplesModal');
}

function loadExample(exampleName) {
    const example = EXAMPLES[exampleName];
    if (!example) return;
    
    if (DB[exampleName]) {
        showToast(`La relation "${exampleName}" existe déjà`, 'error');
        return;
    }
    
    DB[exampleName] = [...example.data];
    refreshSidebar();
    closeModal('examplesModal');
    showToast(`Exemple "${exampleName}" chargé avec succès`, 'success');
}

function getLastResult() {
    const resultOutput = document.getElementById('result-output');
    const table = resultOutput.querySelector('table');
    if (!table) return null;
    
    const headers = [];
    table.querySelectorAll('thead th').forEach(th => {
        const text = th.textContent.trim();
        if (text !== 'Actions') headers.push(text);
    });
    
    const data = [];
    table.querySelectorAll('tbody tr').forEach(tr => {
        const row = {};
        const cells = tr.querySelectorAll('td');
        headers.forEach((header, idx) => {
            row[header] = cells[idx] ? cells[idx].textContent.trim() : '';
        });
        data.push(row);
    });
    
    return { headers, data };
}

function updateExportButtons() {
    const hasResult = document.getElementById('result-output').querySelector('table') !== null;
    const exportCSVBtn = document.getElementById('exportCSV');
    const exportJSONBtn = document.getElementById('exportJSON');
    
    if (hasResult) {
        exportCSVBtn.style.opacity = '1';
        exportCSVBtn.style.pointerEvents = 'auto';
        exportJSONBtn.style.opacity = '1';
        exportJSONBtn.style.pointerEvents = 'auto';
    } else {
        exportCSVBtn.style.opacity = '0.5';
        exportCSVBtn.style.pointerEvents = 'none';
        exportJSONBtn.style.opacity = '0.5';
        exportJSONBtn.style.pointerEvents = 'none';
    }
}

function exportToCSV() {
    const result = getLastResult();
    if (!result || result.data.length === 0) {
        showToast('Aucun résultat à exporter', 'error');
        return;
    }
    
    let csv = result.headers.join(',') + '\n';
    result.data.forEach(row => {
        const values = result.headers.map(header => {
            let value = row[header] || '';
            if (typeof value === 'string' && value.includes(',')) {
                value = `"${value}"`;
            }
            return value;
        });
        csv += values.join(',') + '\n';
    });
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `resultat_${new Date().getTime()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showToast('Fichier CSV téléchargé', 'success');
}

function exportToJSON() {
    const result = getLastResult();
    if (!result || result.data.length === 0) {
        showToast('Aucun résultat à exporter', 'error');
        return;
    }
    
    const json = JSON.stringify(result.data, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `resultat_${new Date().getTime()}.json`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showToast('Fichier JSON téléchargé', 'success');
}

let builderData = [];

function toggleBuilder() {
    const builderPanel = document.getElementById('builderPanel');
    builderPanel.style.display = builderPanel.style.display === 'none' ? 'block' : 'none';
    if (builderPanel.style.display === 'block') {
        updateBuilderRelations();
    }
}

function updateBuilderRelations() {
    const builderRelations = document.getElementById('builderRelations');
    builderRelations.innerHTML = '';
    
    for (const tableName of Object.keys(DB)) {
        const div = document.createElement('div');
        div.className = 'relation-item';
        div.draggable = true;
        div.textContent = tableName;
        div.ondragstart = (e) => dragRelation(e, tableName);
        builderRelations.appendChild(div);
    }
    
    if (Object.keys(DB).length === 0) {
        builderRelations.innerHTML = '<div style="color:#94a3b8; padding:1rem; text-align:center;">Aucune relation</div>';
    }
}

function dragRelation(e, tableName) {
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'relation', name: tableName }));
}

function dragOperator(e) {
    const op = e.target.dataset.op;
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'operator', op: op }));
}

function allowDrop(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
}

function dropInWorkspace(e) {
    e.preventDefault();
    try {
        const data = JSON.parse(e.dataTransfer.getData('text/plain'));
        if (data.type === 'relation') {
            builderData = [{ type: 'relation', name: data.name }];
        } else if (data.type === 'operator') {
            builderData.push({ type: 'operator', op: data.op });
        }
        renderBuilderWorkspace();
    } catch (err) {
        showToast('Erreur : données invalides', 'error');
    }
}

function renderBuilderWorkspace() {
    const workspace = document.getElementById('builderWorkspace');
    if (builderData.length === 0) {
        workspace.innerHTML = '<div style="color:#94a3b8; text-align:center; padding:1rem;">Glissez une relation ici</div>';
        return;
    }
    
    let html = '<div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">';
    builderData.forEach((item, idx) => {
        if (item.type === 'relation') {
            html += `<span class="builder-item">${item.name} <button class="close-btn" onclick="removeBuilderItem(${idx})">✕</button></span>`;
        } else {
            html += `<span class="builder-operator">${item.op}</span>`;
        }
    });
    html += '</div>';
    workspace.innerHTML = html;
}

function removeBuilderItem(idx) {
    builderData.splice(idx, 1);
    renderBuilderWorkspace();
}

function buildQueryFromBuilder() {
    if (builderData.length === 0) {
        showToast('Veuillez ajouter au moins une relation', 'error');
        return;
    }
    
    let query = '';
    for (let i = 0; i < builderData.length; i++) {
        const item = builderData[i];
        if (item.type === 'relation') {
            query += item.name;
        } else if (item.type === 'operator') {
            if (item.op === 'σ') {
                const condition = prompt('Entrez la condition (ex: age > 20):');
                if (condition) query = `σ[${condition}](${query})`;
            } else if (item.op === 'π') {
                const columns = prompt('Entrez les colonnes (ex: nom, age):');
                if (columns) query = `π[${columns}](${query})`;
            } else if (item.op === 'ρ') {
                const newName = prompt('Entrez le nouveau nom:');
                if (newName) query = `ρ[${newName}](${query})`;
            } else if (['⨝', '∪', '-'].includes(item.op)) {
                const nextRel = prompt('Entrez la deuxième relation:');
                if (nextRel) query = `${query} ${item.op} ${nextRel}`;
            }
        }
    }
    
    if (query) {
        queryInput.value = query;
        runQuery();
        toggleBuilder();
    }
}

function clearBuilder() {
    builderData = [];
    renderBuilderWorkspace();
}

function validateSchemaCompatibility(op, table1, table2 = null) {
    if (!table1 || table1.length === 0) {
        return { valid: false, message: 'La première relation est vide' };
    }
    
    const cols1 = Object.keys(table1[0]);
    
    if (table2) {
        if (table2.length === 0) {
            return { valid: false, message: 'La deuxième relation est vide' };
        }
        const cols2 = Object.keys(table2[0]);
        
        if (op === 'union' || op === 'difference') {
            if (cols1.length !== cols2.length) {
                return { valid: false, message: `Incompatibilité de schéma : ${cols1.length} colonnes vs ${cols2.length}` };
            }
        } else if (op === 'join') {
            const common = cols1.filter(c => cols2.includes(c));
            if (common.length === 0) {
                return { valid: false, message: 'Les relations n\'ont pas de colonnes communes pour la jointure' };
            }
        }
    }
    
    return { valid: true };
}

initSidebar();
