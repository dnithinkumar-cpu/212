/**
 * Google Apps Script backend template for a shared scoreboard.
 *
 * Store one full scoreboard JSON document per board ID in a Google Sheet.
 *
 * Sheet columns:
 *   A: boardId
 *   B: revision
 *   C: updatedAt ISO string
 *   D: appJson
 *
 * Deploy as a Web App:
 *   - Execute as: Me
 *   - Who has access: Anyone with the link
 *
 * Frontend contract:
 *   GET  .../exec?board=my-table
 *     -> { ok: true, boardId, revision, updatedAt, app }
 *
 *   POST .../exec
 *     body:
 *       {
 *         "boardId": "my-table",
 *         "baseRevision": 3,
 *         "app": { ...full scoreboard state... }
 *       }
 *
 *   On save:
 *     - if baseRevision matches current revision, save succeeds
 *     - otherwise returns a conflict response so the frontend can reload latest state
 */

const SPREADSHEET_ID = 'PASTE_YOUR_SPREADSHEET_ID_HERE';
const SHEET_NAME = 'boards';

function doGet(e) {
  try {
    const boardId = normalizeBoardId_(e && e.parameter && e.parameter.board);
    const sheet = ensureSheet_();
    const row = findBoardRow_(sheet, boardId);

    if (!row) {
      return json_({
        ok: true,
        boardId,
        revision: 0,
        updatedAt: null,
        app: null,
      });
    }

    const values = sheet.getRange(row, 1, 1, 4).getValues()[0];
    return json_({
      ok: true,
      boardId: values[0],
      revision: Number(values[1] || 0),
      updatedAt: values[2] || null,
      app: values[3] ? JSON.parse(values[3]) : null,
    });
  } catch (error) {
    return json_({ ok: false, error: String(error) });
  }
}

function doPost(e) {
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const boardId = normalizeBoardId_(payload.boardId);
    const baseRevision = Number(payload.baseRevision || 0);
    const nextApp = payload.app;

    if (!nextApp || typeof nextApp !== 'object') {
      return json_({ ok: false, error: 'Missing app payload' });
    }

    const sheet = ensureSheet_();
    const row = findBoardRow_(sheet, boardId);
    const now = new Date().toISOString();

    if (!row) {
      const newRevision = 1;
      sheet.appendRow([boardId, newRevision, now, JSON.stringify(nextApp)]);
      return json_({
        ok: true,
        boardId,
        revision: newRevision,
        updatedAt: now,
      });
    }

    const currentValues = sheet.getRange(row, 1, 1, 4).getValues()[0];
    const currentRevision = Number(currentValues[1] || 0);

    if (baseRevision !== currentRevision) {
      return json_({
        ok: false,
        conflict: true,
        boardId,
        revision: currentRevision,
        updatedAt: currentValues[2] || null,
        app: currentValues[3] ? JSON.parse(currentValues[3]) : null,
      });
    }

    const newRevision = currentRevision + 1;
    sheet.getRange(row, 1, 1, 4).setValues([[boardId, newRevision, now, JSON.stringify(nextApp)]]);

    return json_({
      ok: true,
      boardId,
      revision: newRevision,
      updatedAt: now,
    });
  } catch (error) {
    return json_({ ok: false, error: String(error) });
  }
}

function ensureSheet_() {
  if (!SPREADSHEET_ID || SPREADSHEET_ID === 'PASTE_YOUR_SPREADSHEET_ID_HERE') {
    throw new Error('Set SPREADSHEET_ID before deploying');
  }

  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, 4).setValues([['boardId', 'revision', 'updatedAt', 'appJson']]);
  }
  return sheet;
}

function findBoardRow_(sheet, boardId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === boardId) {
      return i + 2;
    }
  }
  return null;
}

function normalizeBoardId_(boardId) {
  const clean = String(boardId || 'default-board').trim();
  return clean || 'default-board';
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
