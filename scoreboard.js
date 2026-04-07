$(document).ready(function(){
    $('#playersSetup_button').click(openPlayersSetup);
    $('#startSession_button').click(startNewSession);
    $('#sessionList_button').click(showSessionList);
    //$('#copyAppData_button').click(copyAppData);
    $('#resetGame_button').click(resetGame);
    $('#nextGame_button').click(nextGame);
    $('#updateGame_button').click(updateGame);
    $('#updateCancel_button').click(cancelUpdate);
    $('#addPlayer_button').click(addPlayer);
    $('body').on('click', '.deletePlayer_button', deletePlayer);
    $('body').on('change', '.playerType_select', changePlayerType);
    $('#sessionList').on('click', 'td', viewSessionDetails);
    $('#gameBoard').on('input', '.gameBoard_bonus', calculateCreditOnBonusChange);
    $('#gameBoard').on('input', '.gameBoard_points', onPointsChange);
    $('#gameBoard').on('input', '#gameBoard_credits_0', onKittyCreditsChange);
    $('#gameBoard').on('click', '.scoreCard_winner', setWinner);
    $('#gameBoard').on('click', '.scoreCard_pname', toggleScoreCard);
    $('#editGameBoard').on('input', '.editGameBoard_bonus', onEditBonus);
    $('#editGameBoard').on('input', '.editGameBoard_points', onEditPoints);
    $('#editGameBoard').on('input', '#editGameBoard_credits_0', onEditKittyCredits);
    $('#saveRemoteConfig_button').click(saveRemoteSettings);
    $('#syncNow_button').click(syncNow);
    $('#copySharedLink_button').click(copySharedLink);
    init();
    initRemoteSync();
});

function init() {
    var storedApp = localStorage.getItem('app');
    if(storedApp) {
        localStorage.setItem('appBkp', storedApp);
        app = JSON.parse(storedApp);
        normalizeLoadedApp();
        if(app.players) {
            for(var i in app.players) {
                loadPlayer(app.players[i]);
            }
        }
        $('#home_kittyPoints').val(app.kittyPoints);
        if(app.curSession) {
            for(var i in app.sessions) {
                if(app.curSession.id == app.sessions[i].id && app.sessions[i].status=='Open') {
                    app.curSession = app.sessions[i];
                    break;
                }
            }
            for(var i in app.curSession.games) {
                if(app.curSession.games[i].status == 'In Progress') {
                    app.curSession.curGame = app.curSession.games[i];
                }
                //Hack to fix a bug - can be removed later
                var g = app.curSession.games[i];
                var totalCredits = 0;
                for(s in g.scoreCards) {
                    if(g.scoreCards[s].active == undefined) {
                        g.scoreCards[s].active = true;
                    }
                    if(g.scoreCards[s].active) {
                        totalCredits += g.scoreCards[s].gameCredit;
                    }
                }
                //if(totalCredits != 0) {
                    recalculateCreditsForGame(g);
                //}
            }
            $('#container').removeClass('noSession');
            $('#container').addClass('hasSession');
            refreshSessionSummaryOnHome();
            loadCurGame(app.curSession, app.curSession.curGame);
            if(app.curSession.curGame.winner) {
                $('#scoreCard_'+app.curSession.curGame.winner).addClass('winner');
                $('#gameBoard_points_'+app.curSession.curGame.winner).val('');
                $('#gameBoard').attr('winnerSelected','true');
            }
        }
        if(app.sessions && app.sessions.length > 0) {
            $('#sessionList_button').removeAttr('disabled');
        }
    } else {
        $('#newPlayer_text').val('Kitty');
        addPlayer();
    }
}

function copyAppData() {
    //navigator.clipboard.writeText(JSON.stringify(app));

    var dummy = document.createElement("textarea");
    document.body.appendChild(dummy);    
    dummy.value = JSON.stringify(app);  
    if (navigator.userAgent.match(/ipad|ipod|iphone/i)) {    
        dummy.contentEditable = true;    
        dummy.readOnly = true;    
        var range = document.createRange();    
        range.selectNodeContents(dummy);    
        var selection = window.getSelection();    
        selection.removeAllRanges();    
        selection.addRange(range);    
        dummy.setSelectionRange(0, 999999);    
    } else {
        dummy.select();
    }
    document.execCommand("copy");
    document.body.removeChild(dummy);

}

function goToHome() {
    $('#container').attr('currentSection', 'home');
}

function playNextGame() {
    $('#container').attr('currentSection', 'scoreBoard_section');
}

function openPlayersSetup() {
    $('#container').attr('currentSection', 'playersSetup_section');
}

function releaseNotes() {
    $('#container').attr('currentSection', 'releaseNotes_section');
}

function saveApp() {
    localStorage.setItem('app',JSON.stringify(app));
    queueRemoteSave();
}

var remoteSync = {
    configKey: 'appRemoteConfig',
    boardId: '',
    backendUrl: '',
    revision: 0,
    updatedAt: null,
    pollTimer: null,
    pollIntervalMs: 5000,
    isSaving: false,
    pendingSave: false,
    suppressSave: false,
    statusClass: 'text-muted'
};

function loadRemoteConfig() {
    var config = {};
    var storedConfig = localStorage.getItem(remoteSync.configKey);
    if(storedConfig) {
        try {
            config = JSON.parse(storedConfig) || {};
        } catch (err) {
            config = {};
        }
    }

    var params = new URLSearchParams(window.location.search);
    var queryBackend = params.get('backend');
    var queryBoard = params.get('board');
    if(queryBackend) {
        config.backendUrl = queryBackend;
    }
    if(queryBoard) {
        config.boardId = queryBoard;
    }

    remoteSync.backendUrl = normalizeRemoteUrl(config.backendUrl || '');
    remoteSync.boardId = String(config.boardId || '').trim();

    $('#remoteBackendUrl_text').val(remoteSync.backendUrl);
    $('#remoteBoardId_text').val(remoteSync.boardId);

    persistRemoteConfig();
}

function persistRemoteConfig() {
    localStorage.setItem(remoteSync.configKey, JSON.stringify({
        backendUrl: remoteSync.backendUrl,
        boardId: remoteSync.boardId
    }));
}

function normalizeRemoteUrl(url) {
    return String(url || '').trim().replace(/\/+$/,'');
}

function readRemoteConfigFromInputs() {
    remoteSync.backendUrl = normalizeRemoteUrl($('#remoteBackendUrl_text').val());
    remoteSync.boardId = String($('#remoteBoardId_text').val() || '').trim();
}

function isRemoteSyncConfigured() {
    return remoteSync.backendUrl.length > 0 && remoteSync.boardId.length > 0;
}

function resetRemoteRevision() {
    remoteSync.revision = 0;
    remoteSync.updatedAt = null;
}

function getRemoteStatusSuffix() {
    if(!isRemoteSyncConfigured()) {
        return '';
    }
    var parts = ['Board: ' + remoteSync.boardId];
    parts.push('Rev ' + Number(remoteSync.revision || 0));
    if(remoteSync.updatedAt) {
        parts.push('Updated ' + formatTimestamp(remoteSync.updatedAt));
    }
    return ' ' + parts.join(' | ');
}

function updateRemoteStatus(message, statusClass) {
    remoteSync.statusClass = statusClass || remoteSync.statusClass || 'text-muted';
    var statusElem = $('#remoteSyncStatus');
    statusElem.removeClass('text-muted text-success text-danger');
    statusElem.addClass(remoteSync.statusClass);
    if(!message) {
        message = isRemoteSyncConfigured()
            ? 'Shared board connected.' + getRemoteStatusSuffix()
            : 'Local only. Add a backend URL and board ID to sync across phones.';
    } else if(isRemoteSyncConfigured()) {
        message += getRemoteStatusSuffix();
    }
    statusElem.text(message);
}

function formatTimestamp(value) {
    if(!value) {
        return '';
    }
    var date = new Date(value);
    if(isNaN(date.getTime())) {
        return value;
    }
    return date.toLocaleString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
    });
}

function initRemoteSync() {
    loadRemoteConfig();
    if(!isRemoteSyncConfigured()) {
        updateRemoteStatus('', 'text-muted');
        return;
    }
    updateRemoteStatus('Connecting to shared board...', 'text-muted');
    restartRemotePolling();
    fetchRemoteApp(true, false);
}

function restartRemotePolling() {
    if(remoteSync.pollTimer) {
        clearInterval(remoteSync.pollTimer);
        remoteSync.pollTimer = null;
    }
    if(!isRemoteSyncConfigured()) {
        return;
    }
    remoteSync.pollTimer = setInterval(function() {
        if(remoteSync.isSaving || document.hidden) {
            return;
        }
        fetchRemoteApp(false, false);
    }, remoteSync.pollIntervalMs);
}

function saveRemoteSettings() {
    readRemoteConfigFromInputs();
    persistRemoteConfig();
    resetRemoteRevision();
    restartRemotePolling();
    if(!isRemoteSyncConfigured()) {
        updateRemoteStatus('', 'text-muted');
        return;
    }
    updateRemoteStatus('Connecting to shared board...', 'text-muted');
    fetchRemoteApp(true, true);
}

function getRemoteFetchUrl() {
    return remoteSync.backendUrl + '?board=' + encodeURIComponent(remoteSync.boardId);
}

function syncNow() {
    if(!isRemoteSyncConfigured()) {
        updateRemoteStatus('Enter both Apps Script URL and board ID first.', 'text-danger');
        return;
    }
    updateRemoteStatus('Syncing now...', 'text-muted');
    fetchRemoteApp(true, true);
}

function fetchRemoteApp(allowSeed, alertOnConflict) {
    if(!isRemoteSyncConfigured()) {
        return;
    }
    fetch(getRemoteFetchUrl(), {
        method: 'GET',
        cache: 'no-store'
    }).then(function(response) {
        return response.json();
    }).then(function(payload) {
        if(!payload || !payload.ok) {
            updateRemoteStatus('Shared sync failed to load.', 'text-danger');
            return;
        }
        remoteSync.revision = Number(payload.revision || 0);
        remoteSync.updatedAt = payload.updatedAt || null;
        if(payload.app) {
            var wasApplied = applyRemoteApp(payload.app, payload.revision, payload.updatedAt, alertOnConflict);
            if(!wasApplied) {
                updateRemoteStatus('Shared board is up to date.', 'text-success');
            }
            return;
        }
        if(allowSeed && localStorage.getItem('app')) {
            updateRemoteStatus('Shared board is empty. Uploading local data...', 'text-muted');
            pushRemoteApp();
            return;
        }
        updateRemoteStatus('Connected. Shared board is empty.', 'text-success');
    }).catch(function() {
        updateRemoteStatus('Could not reach the shared board.', 'text-danger');
    });
}

function applyRemoteApp(remoteApp, revision, updatedAt, alertOnConflict) {
    var remoteSerialized = JSON.stringify(remoteApp);
    var localSerialized = JSON.stringify(app);
    remoteSync.revision = Number(revision || 0);
    remoteSync.updatedAt = updatedAt || null;

    if(remoteSerialized === localSerialized) {
        return false;
    }

    remoteSync.suppressSave = true;
    app = remoteApp;
    normalizeLoadedApp();
    localStorage.setItem('app', remoteSerialized);
    localStorage.setItem('appBkp', remoteSerialized);
    remoteSync.suppressSave = false;

    if(alertOnConflict) {
        alert('A newer shared version was found. Reloading the latest board now.');
    }
    location.reload();
    return true;
}

function queueRemoteSave() {
    if(remoteSync.suppressSave || !isRemoteSyncConfigured()) {
        return;
    }
    if(remoteSync.isSaving) {
        remoteSync.pendingSave = true;
        return;
    }
    pushRemoteApp();
}

function pushRemoteApp() {
    if(remoteSync.suppressSave || !isRemoteSyncConfigured()) {
        return;
    }

    remoteSync.isSaving = true;
    remoteSync.pendingSave = false;
    updateRemoteStatus('Saving to shared board...', 'text-muted');

    fetch(remoteSync.backendUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify({
            boardId: remoteSync.boardId,
            baseRevision: Number(remoteSync.revision || 0),
            app: app
        })
    }).then(function(response) {
        return response.json();
    }).then(function(payload) {
        if(payload && payload.ok) {
            remoteSync.revision = Number(payload.revision || remoteSync.revision || 0);
            remoteSync.updatedAt = payload.updatedAt || remoteSync.updatedAt || null;
            updateRemoteStatus('Saved to shared board.', 'text-success');
            return;
        }

        if(payload && payload.conflict && payload.app) {
            updateRemoteStatus('Another phone saved first. Loading latest shared board...', 'text-danger');
            applyRemoteApp(payload.app, payload.revision, payload.updatedAt, true);
            return;
        }

        updateRemoteStatus('Shared save failed.', 'text-danger');
    }).catch(function() {
        updateRemoteStatus('Could not save to the shared board.', 'text-danger');
    }).finally(function() {
        remoteSync.isSaving = false;
        if(remoteSync.pendingSave) {
            pushRemoteApp();
        }
    });
}

function buildSharedLink() {
    if(!isRemoteSyncConfigured()) {
        return '';
    }
    var url = new URL(window.location.href);
    url.searchParams.set('backend', remoteSync.backendUrl);
    url.searchParams.set('board', remoteSync.boardId);
    return url.toString();
}

function copyText(text) {
    if(!text) {
        return;
    }
    if(navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
        return;
    }

    var dummy = document.createElement('textarea');
    document.body.appendChild(dummy);
    dummy.value = text;
    dummy.select();
    document.execCommand('copy');
    document.body.removeChild(dummy);
}

function copySharedLink() {
    if(!isRemoteSyncConfigured()) {
        updateRemoteStatus('Connect a shared board before copying the link.', 'text-danger');
        return;
    }
    copyText(buildSharedLink());
    updateRemoteStatus('Shared link copied.', 'text-success');
}

function normalizePlayer(player) {
    if(!player) {
        return player;
    }
    if(player.id == 0) {
        player.type = 'kitty';
        return player;
    }
    player.type = player.type == 'double' ? 'double' : 'single';
    return player;
}

function normalizeLoadedApp() {
    if(!app.players) {
        app.players = [];
    }
    var playerMap = {};
    for(var i in app.players) {
        normalizePlayer(app.players[i]);
        playerMap[app.players[i].id] = app.players[i];
    }
    if(!app.sessions) {
        app.sessions = [];
    }
    for(var s in app.sessions) {
        var session = app.sessions[s];
        if(!session.games) {
            session.games = [];
        }
        for(var g in session.games) {
            var game = session.games[g];
            if(!game.scoreCards) {
                game.scoreCards = [];
            }
            for(var c in game.scoreCards) {
                var card = game.scoreCards[c];
                if(card.active == undefined) {
                    card.active = true;
                }
                if(card.player) {
                    if(playerMap[card.player.id]) {
                        card.player.name = playerMap[card.player.id].name;
                        card.player.type = playerMap[card.player.id].type;
                    } else {
                        normalizePlayer(card.player);
                    }
                }
            }
        }
    }
}

function getPlayerType(player) {
    if(!player) {
        return 'single';
    }
    if(player.id == 0) {
        return 'kitty';
    }
    return player.type == 'double' ? 'double' : 'single';
}

function isKittyPlayer(player) {
    return !!player && (player.id == 0 || getPlayerType(player) == 'kitty' || player.name == 'Kitty');
}

function getPlayerTypeLabel(player) {
    var type = getPlayerType(player);
    if(type == 'double') {
        return 'Double';
    }
    if(type == 'kitty') {
        return 'Kitty';
    }
    return 'Single';
}

function getPlayerWeight(player) {
    return getPlayerType(player) == 'double' ? 2 : 1;
}

function renderPlayerName(player) {
    if(!player) {
        return '';
    }
    var type = getPlayerType(player);
    if(type == 'kitty') {
        return player.name;
    }
    return player.name + ' <span class="badge rounded-pill ' + (type == 'double' ? 'text-bg-warning' : 'text-bg-secondary') + ' player-mode-badge">' + (type == 'double' ? 'D' : 'S') + '</span>';
}

function getSettlementMultiplier(payerPlayer, receiverPlayer) {
    return getPlayerType(payerPlayer) == 'double' && getPlayerType(receiverPlayer) == 'double' ? 2 : 1;
}

function syncPlayerMetaEverywhere(player) {
    normalizePlayer(player);
    for(var s in app.sessions) {
        var session = app.sessions[s];
        for(var g in session.games) {
            var game = session.games[g];
            for(var c in game.scoreCards) {
                var card = game.scoreCards[c];
                if(card.player && card.player.id == player.id) {
                    card.player.name = player.name;
                    card.player.type = player.type;
                }
            }
            recalculateCreditsForGame(game);
        }
    }
}

function addPlayer() {
    var pname = $('#newPlayer_text').val();
    if(pname == null || pname.length == 0) {
        return;
    }
    var players = app.players;
    for(var i in players) {
        if(players[i].name == pname) {
            return;
        }
    }
    var player = {
        id : app.nextPlayerId,
        name : pname,
        type : (pname == 'Kitty' ? 'kitty' : ($('#newPlayer_type').val() == 'double' ? 'double' : 'single'))
    }
    players.push(player);
    app.nextPlayerId++;

    if(app.curSession) {
        var game = app.curSession.curGame;
        var card = {};
        card.player = player;
        card.gameCredit = 0;
        card.active = true;
        game.scoreCards.push(card);
        addScoreCard(card);
    }

    loadPlayer(player);
    saveApp();
}

function loadPlayer(player) {
    normalizePlayer(player);
    if(app.players.length >= 3) {
        $('#startSession_button').removeAttr('disabled');
    }

    $('#playerNames > tbody').append(
        '<tr id="player_'+player.id+'">'
            +'<td>'+player.name+'</td>'
            +'<td>'
                +(player.id==0?'—':'<select class="form-select form-select-sm playerType_select" data-player-id="'+player.id+'"><option value="single" '+(getPlayerType(player)=='single'?'selected="selected"':'')+'>Single</option><option value="double" '+(getPlayerType(player)=='double'?'selected="selected"':'')+'>Double</option></select>')
            +'</td>'
            +'<td>'
                +(player.id==0?'':'<button type="button" class="btn btn-danger deletePlayer_button">X</button>')
            +'</td>'
        +'</tr>'
    );
    
    $('#newPlayer_text').val('');
    $('#newPlayer_type').val('single');
}

function changePlayerType() {
    var playerId = $(this).attr('data-player-id');
    for(var i in app.players) {
        if(app.players[i].id == playerId) {
            app.players[i].type = $(this).val() == 'double' ? 'double' : 'single';
            syncPlayerMetaEverywhere(app.players[i]);
            saveApp();
            location.reload();
            return;
        }
    }
}

function deletePlayer() {
    var playerId = $(this).parents('tr').attr('id').replace('player_','');
    var players = app.players.filter(function(val){
        if(val.id == playerId) {
            return false;
        }
        return true;
    });
    app.players = players;
    $(this).parents('tr').remove();

    if(players.length < 2) {
        $('#startSession_button').attr('disabled','');
    }

    if(app.curSession) {
        var game = app.curSession.curGame;
        var cards = game.scoreCards.filter(function(val){
            if(val.player.id == playerId) {
                return false;
            }
            return true;
        });
        game.scoreCards = cards;
        $('#scoreCard_'+playerId).remove();
        calculateCredit();
    }
    saveApp();
}

function startNewSession() {
    var session = {};
    session.startTime = new Date();
    session.id = app.nextSessionId++;
    session.name = session.startTime.toLocaleDateString('en-IN',{ year: 'numeric', month: 'short', day: 'numeric' }) + ' - ' + session.id;
    session.status = 'Open';
    session.games = [];
    app.curSession = session;
    app.sessions.push(session);
    newGame();
    $('#container').removeClass('noSession');
    $('#container').addClass('hasSession');
    if(app.sessions.length == 6) {
        app.sessions.shift();
    }
    saveApp();
}

function closeSession() {
    var session = app.curSession;
    session.endTime = new Date();
    session.status = 'Closed';
    app.curSession = null;
    $('#container').removeClass('hasSession');
    $('#container').addClass('noSession');
    saveApp();
}

function reopenSession() {
    var sessionId = $('#sessionDetails_section').attr('sid');
    var session = getSessionForId(sessionId);
    if(app.curSession) {
        app.curSession.status = 'Closed';
    }
    app.curSession = session;
    session.status = 'Open';
    newGame();
    
    $('#container').removeClass('noSession');
    $('#container').addClass('hasSession');
    $('#sessionDetails_reopen').hide();
    $('#sessionDetails_play').show();
    $('#sessionDetails_section').removeClass('session-closed');

    saveApp();
}

function setKittyPoints() {
    app.kittyPoints = Number($('#home_kittyPoints').val());
    if(app.curSession) {
        app.curSession.curGame.scoreCards[0].gameCredit = app.kittyPoints;
        $('#gameBoard_credits_0').val(app.kittyPoints);
        if(app.curSession.curGame.winner) {
            calculateCredit();
        }
    }
    saveApp();
}

function getGameForName(gameName) {
    var session = app.curSession;
    for(var g in session.games) {
        if(session.games[g].name == gameName) {
            return session.games[g];
        }
    }
    return null;
}

function editGame(gameName) {
    $('#editGameBoard > tbody').empty();
    var game = getGameForName(gameName);
    app.curSession.gameForEdit = cloneGame(game);
    for(var c in game.scoreCards) {
        addScoreCard(game.scoreCards[c], 'editGameBoard', game);
    }
    $('#editGameBoard').attr('winnerSelected','true');
    //$('#editGameBoard').attr('gameForEdit',game.name);
    $('#editScoreBoard_title').text('Edit Game: '+app.curSession.name+' / '+game.name);
    $('#container').attr('currentSection', 'editGame_section');
}

function cloneGame(game) {
    var g = {
        'name': game.name,
        'winner': game.winner,
        'status': game.status,
        'scoreCards': []
    };
    for(var c in game.scoreCards) {
        g.scoreCards.push(cloneScoreCard(game.scoreCards[c]));
    }
    return g;
}

function cloneScoreCard(scoreCard) {
    var sc = {
        'active': scoreCard.active,
        'points': scoreCard.points,
        'bonus': scoreCard.bonus,
        'gameCredit': scoreCard.gameCredit,
        'player': {
            'id': scoreCard.player.id,
            'name': scoreCard.player.name,
            'type': getPlayerType(scoreCard.player)
        }
    }
    return sc;
}

function newGame() {
    $('#gameBoard > tbody').empty();
    var session = app.curSession;
    var game = {
        name: 'Game '+ (session.games.length+1),
        status: 'In Progress'
    }
    if(session.curGame && session.curGame.status == 'In Progress') {
        game = session.curGame;
        loadCurGame(session, game);
        return;
    }
    session.curGame = game;
    session.games.push(game);
    var scoreCards = [];
    for(var p in app.players) {
        var card = {};
        normalizePlayer(app.players[p]);
        card.player = app.players[p];
        card.points = null;
        card.bonus = null;
        card.active = true;
        if(app.players[p].id == 0) {
            card.gameCredit = app.kittyPoints;
        } else {
            card.gameCredit = 0;
        }
        scoreCards.push(card);
        //addScoreCard(card);
    }
    game.scoreCards = scoreCards;
    
    loadCurGame(session, game);
}

function loadCurGame(session, game) {
    if(app.sessions.length == 1 && session.games.length == 1) {
        $('#sessionList_button').removeAttr('disabled');
    }

    for(var i in game.scoreCards) {
        addScoreCard(game.scoreCards[i]);
    }

    $('#scoreBoard_title').empty();
    $('#scoreBoard_title').append(
            '<ol class="breadcrumb">'
                +'<li class="breadcrumb-item"><a href="#" onclick="goToHome()">Home</a></li>'
                +'<li class="breadcrumb-item"><a href="#" onclick="showSessionList()">Sessions</a></li>'
                +'<li class="breadcrumb-item"><a href="#" onclick="viewDetailsOfSession(\''+session.id+'\')">'+session.name+'</a></li>'
                +'<li class="breadcrumb-item active" aria-current="page">'+game.name+'</li>'
            +'</ol>');
    
    refreshSessionSummaryOnHome()
    $('#gameBoard').attr('winnerSelected','false');
}

function refreshSessionSummaryOnHome() {
    $('#home_sessionSummary').empty();
    $('#home_sessionSummary').append(createSessionSummaryTable(app.curSession));
    $('#home_sessionHeader').empty();
    $('#home_sessionHeader').append(app.curSession.name + ' ( '+getGamesPlayed(app.curSession)+' Games )');
}

function addScoreCard(scoreCard, gameTableName, game) {
    if(!gameTableName) {
        gameTableName = 'gameBoard';
    }
    if(scoreCard.player.id == 0) {
        $('#'+gameTableName+' > tbody').append(
            '<tr id="scoreCard_'+scoreCard.player.id+'">'
                +'<td></td>'
                +'<td style="text-align:left">'+renderPlayerName(scoreCard.player)+'</td>'
                +'<td></td>'
                +'<td></td>'
                +'<td><input type="text" size="3" id="'+gameTableName+'_credits_0" value="'+scoreCard.gameCredit+'"/></td>'
            +'</tr>'
        );
        return;
    }
    var cls = scoreCard.active? 'activeCard': 'inactiveCard';
    cls += (game && game.winner==scoreCard.player.id ?' winner':'');
    $('#'+gameTableName+' > tbody').append(
        '<tr id="scoreCard_'+scoreCard.player.id+'" class="'+cls+'">'
            +'<td><input type="radio" name="scoreCard_winner" class="scoreCard_winner"'+(game && game.winner==scoreCard.player.id?' checked="true" ':'')+'/></td>'
            +'<td style="text-align:left"><span class="scoreCard_pname">'+renderPlayerName(scoreCard.player)+'</span></td>'
            +'<td>'
                +'<input type="text" size="3" class="'+gameTableName+'_points" id="'+gameTableName+'_points_'+scoreCard.player.id+'" value="'+(scoreCard.points==null?'':scoreCard.points)+'"/>'
                +'<img src="./trophy-32.png" alt="Winner" class="winner_logo" />'
            +'</td>'
            +'<td><input type="text" size="3" class="'+gameTableName+'_bonus" id="'+gameTableName+'_bonus_'+scoreCard.player.id+'" value="'+(scoreCard.bonus==null?'':scoreCard.bonus)+'"/></td>'
            +'<td class="scoreCard_credit" id="'+gameTableName+'_gameCredit_'+scoreCard.player.id+'">'+(scoreCard.active?scoreCard.gameCredit:'')+'</td>'
        +'</tr>'
    );
}

function setWinner() {
    var id = $(this).parents('tr').attr('id').replace('scoreCard_', '');
    if(app.curSession.curGame.winner) {
        $('#scoreCard_'+app.curSession.curGame.winner).removeClass('winner');
    }
    app.curSession.curGame.winner = id;
    $('#scoreCard_'+id).addClass('winner');
    $('#gameBoard_points_'+id).val('');
    $('#gameBoard').attr('winnerSelected','true');
    calculateCreditOnPointsChange(id);
    saveApp();
}

function toggleScoreCard() {
    var id = $(this).parents('tr').attr('id').replace('scoreCard_', '');
    var sc = null
    for(var i in app.curSession.curGame.scoreCards) {
        if(id == app.curSession.curGame.scoreCards[i].player.id) {
            sc = app.curSession.curGame.scoreCards[i];
            if(sc.active) {
                sc.active = false;
                $(this).parents('tr').removeClass('activeCard');
                $(this).parents('tr').addClass('inactiveCard');
            } else {
                sc.active = true;
                $(this).parents('tr').removeClass('inactiveCard');
                $(this).parents('tr').addClass('activeCard');
            }
            break;
        }
    }
    calculateCreditForgame(app.curSession.curGame, false);
    if(sc && !sc.active) {
        $(this).parents('tr').find('.scoreCard_credit').text('');
    }
}

function onEditBonus() {
    var id = $(this).attr('id').replace('editGameBoard_bonus_', '');
    var game = app.curSession.gameForEdit; //getGameForName($('#editGameBoard').attr('gameForEdit'));
    var cards = game.scoreCards;
    for(var i in cards) {
        if(cards[i].player.id == id) {
            cards[i].bonus = parseOptionalNumber($(this).val());
            break;
        }
    }
    calculateCreditForgame(game, true);
}

function calculateCreditOnBonusChange() {
    var id = $(this).attr('id').replace('gameBoard_bonus_', '');
    var cards = app.curSession.curGame.scoreCards;
    for(var i in cards) {
        if(cards[i].player.id == id) {
            cards[i].bonus = parseOptionalNumber($(this).val());
            break;
        }
    }
    calculateCredit();
}

function onEditPoints() {
    var id = $(this).attr('id').replace('editGameBoard_points_', '');
    var game = app.curSession.gameForEdit; //getGameForName($('#editGameBoard').attr('gameForEdit'));
    var cards = game.scoreCards;
    for(var i in cards) {
        if(cards[i].player.id == id) {
            cards[i].points = parseOptionalNumber($('#editGameBoard_points_'+id).val());
            break;
        }
    }
    calculateCreditForgame(game, true);
}

function onPointsChange() {
    var id = $(this).attr('id').replace('gameBoard_points_', '');
    calculateCreditOnPointsChange(id);
}

function calculateCreditOnPointsChange(id) {
    var cards = app.curSession.curGame.scoreCards;
    for(var i in cards) {
        if(cards[i].player.id == id) {
            cards[i].points = parseOptionalNumber($('#gameBoard_points_'+id).val());
            break;
        }
    }
    calculateCredit();
}

function onEditKittyCredits() {
    var credits = Number($(this).val());
    var game = app.curSession.gameForEdit; //getGameForName($('#editGameBoard').attr('gameForEdit'));
    game.scoreCards[0].gameCredit = credits;
    calculateCreditForgame(game, true);
}

function onKittyCreditsChange() {
    var credits = Number($(this).val());
    app.kittyPoints = credits;
    app.curSession.curGame.scoreCards[0].gameCredit = credits;
    $('#home_kittyPoints').val(credits);
    calculateCredit();
}

function recalculateCreditsForGame(game) {
    var kittyPoints = 0;
    for(var i in game.scoreCards) {
        if(game.scoreCards[i].player.id == 0) {
            kittyPoints = game.scoreCards[i].gameCredit;
        }
    }
    calculateCreditForGameNoUI(game, kittyPoints);
}

function calculateCreditForgame(game, isEdit) {
    var kittyPoints = isEdit?Number($('#editGameBoard_credits_0').val()):app.kittyPoints;
    var cards = game.scoreCards;
    calculateCreditForGameNoUI(game, kittyPoints);
    for(var i in cards) {
        if(i == 0 || !cards[i].active) {
            continue;
        }
        if(isEdit) {
            $('#editGameBoard_gameCredit_'+cards[i].player.id).text(cards[i].gameCredit);
        } else {
            $('#gameBoard_gameCredit_'+cards[i].player.id).text(cards[i].gameCredit);
        }
    }
    saveApp();
}

function getActivePlayerCards(game) {
    var activeCards = [];
    for(var i = 0; i < game.scoreCards.length; i++) {
        var card = game.scoreCards[i];
        if(card.player.id != 0 && card.active) {
            activeCards.push(card);
        }
    }
    return activeCards;
}

function getCardScore(card) {
    return isEmpty(card.bonus) ? 0 : Number(card.bonus);
}

function getCardPoints(card) {
    return isEmpty(card.points) ? 0 : Number(card.points);
}

function settleBetweenCards(fromCard, toCard, amount) {
    if(!amount) {
        return;
    }
    toCard.gameCredit += amount;
    fromCard.gameCredit -= amount;
}

function settleWinnerAgainstCard(winnerCard, otherCard) {
    var winnerScore = getCardScore(winnerCard);
    var otherScore = getCardScore(otherCard);
    var otherPoints = getCardPoints(otherCard);
    var multiplier = getSettlementMultiplier(otherCard.player, winnerCard.player);
    var netAmount = (winnerScore + otherPoints - otherScore) * multiplier;

    settleBetweenCards(otherCard, winnerCard, netAmount);
}

function settleScoreDifference(cardA, cardB) {
    var multiplier = getSettlementMultiplier(cardA.player, cardB.player);
    var netAmount = (getCardScore(cardA) - getCardScore(cardB)) * multiplier;

    settleBetweenCards(cardB, cardA, netAmount);
}

function calculateCreditForGameNoUI(game, kittyPoints) {
    var cards = getActivePlayerCards(game);
    var winnerCard = null;
    for(var i = 0; i < cards.length; i++) {
        cards[i].gameCredit = 0;
        if(cards[i].player.id == game.winner) {
            winnerCard = cards[i];
        }
    }

    if(!winnerCard) {
        return;
    }

    for(var i = 0; i < cards.length; i++) {
        if(cards[i].player.id == winnerCard.player.id) {
            continue;
        }
        settleWinnerAgainstCard(winnerCard, cards[i]);
    }

    for(var i = 0; i < cards.length; i++) {
        if(cards[i].player.id == winnerCard.player.id) {
            continue;
        }
        for(var j = i + 1; j < cards.length; j++) {
            if(cards[j].player.id == winnerCard.player.id) {
                continue;
            }
            settleScoreDifference(cards[i], cards[j]);
        }
    }

    if(kittyPoints) {
        winnerCard.gameCredit -= kittyPoints;
    }
}

function calculateCredit() {
    calculateCreditForgame(app.curSession.curGame, false);
}

function isEmpty(val) {
    return val == undefined || val == null || Number.isNaN(val);
}

function parseOptionalNumber(val) {
    var text = String(val == null ? '' : val).trim();
    if(text.length == 0) {
        return null;
    }
    var parsed = Number(text);
    return Number.isNaN(parsed) ? null : parsed;
}

function resetGame() {
    var cards = app.curSession.curGame.scoreCards;
    app.curSession.curGame.winner=null;
    for(var i in cards) {
        cards[i].bonus = null;
        cards[i].points = null;
        $('#gameBoard_bonus_'+cards[i].player.id).val(null);
        $('#gameBoard_points_'+cards[i].player.id).val(null);
        $('#gameBoard_gameCredit_'+cards[i].player.id).text(cards[i].gameCredit);
        $('#scoreCard_'+cards[i].player.id).removeClass('winner');
    }
    $('#gameBoard input[type="radio"]').prop("checked", false);
    $('#gameBoard').attr('winnerSelected','false');
    calculateCredit();
    saveApp();
}

function nextGame() {
    if(validateGame(app.curSession.curGame)) {
        app.curSession.curGame.status = 'Done';
        app.curSession.curGame = null;
        newGame();
        viewCurrentSessionDetails();
        saveApp();
    } else {
        alert('Incomplete Score');
    }
}

function validateGame(game) {
    var cards = game.scoreCards;
    for(var i in cards) {
        if(!cards[i].active || isKittyPlayer(cards[i].player)) {
            continue;
        }
        if(isEmpty(cards[i].bonus)) {
            return false;
        }
        if(cards[i].player.id != game.winner && isEmpty(cards[i].points)) {
            return false;
        }
    }
    return true;
}

function cancelUpdate() {
    app.curSession.gameForEdit = null;
    viewCurrentSessionDetails();
}

function updateGame() {
    if(validateGame(app.curSession.gameForEdit)) {
        var gameForEdit = app.curSession.gameForEdit;
        var index = -1;
        for(var g in app.curSession.games) {
            if(gameForEdit.name == app.curSession.games[g].name) {
                index = g;
                break;
            }
        }
        if(index != -1) {
            app.curSession.games[index] = gameForEdit;
            app.curSession.gameForEdit = null;
            refreshSessionSummaryOnHome();
            viewCurrentSessionDetails();
            saveApp();
        }
    } else {
        alert('Incomplete Score');
    }
}

function showSessionList() {
    $('#container').attr('currentSection', 'sessionList_section');
    $('#sessionList > tbody').empty()
    for(var i = app.sessions.length; i > 0; i--) {
        $('#sessionList > tbody').append(
            '<tr id="sessionList_'+app.sessions[i-1].id+'">'
                +'<td>'+app.sessions[i-1].name+'</td>'
            +'</tr>'
        );
    }
    $('#sessionList_title').empty();
    $('#sessionList_title').append(
            '<ol class="breadcrumb">'
                +'<li class="breadcrumb-item"><a href="#" onclick="goToHome()">Home</a></li>'
                +'<li class="breadcrumb-item active">Sessions</li>'
            +'</ol>');
}

function getSessionForId(sessionId) {
    for(var s in app.sessions) {
        if(app.sessions[s].id == sessionId) {
            return app.sessions[s];
        }
    }
    return null;
}

function createSessionSummaryTable(session) {
    var playerIdNameMap = {};
    var playerIdCreditMap = {};
    var playerIds = [];
    for(var g in session.games) {
        var game = session.games[g];
        for(var c in game.scoreCards) {
            var card = game.scoreCards[c];
            if(isKittyPlayer(card.player)) {
                continue;
            }
            if(!playerIdNameMap[card.player.id]) {
                playerIds.push(card.player.id);
                playerIdNameMap[card.player.id] = card.player.name;
                playerIdCreditMap[card.player.id] = ((game.status=='In Progress' || !card.active)?0:card.gameCredit);
            } else {
                playerIdCreditMap[card.player.id] = playerIdCreditMap[card.player.id] + ((game.status=='In Progress' || !card.active)?0:card.gameCredit);
            }
        }
    }
    var sessionTable = '<table class="table tabled-bordered border-primary table-striped"><tbody>';
    for(var p in playerIds) {
        sessionTable += ('<tr>'
                            +'<td style="text-align:left">'+playerIdNameMap[playerIds[p]]+'</td>'
                            +'<td>'+playerIdCreditMap[playerIds[p]]+'</td>'
                        +'</tr>');
    }
    sessionTable += '</tbody></table>';
    return sessionTable;
}

function getGamesPlayed(session) {
    return session.curGame && session.curGame.status == 'In Progress' ? session.games.length -1 : session.games.length;
}

function loadSessionSummary(session, parentElemSummary) {
    parentElemSummary.empty();
    var sessionTable=
        '<div class="col-sm-12 col-md-6">'
        +'<div class="card">'
            +'<div class="card-header">Session Summary ( '+getGamesPlayed(session)+' Games )</div>'
            +'<div class="card-body p-0">'
                +'<div class="container"><div class="row"><div class="col p-0">';
    sessionTable += createSessionSummaryTable(session);
    sessionTable += '</div></div></div></div></div></div>';
    parentElemSummary.append(sessionTable);
}

function loadSessionGames(session, parentElemGames) {
    parentElemGames.empty();
    var isLastGame = true;
    for(var g=session.games.length; g>0 ;g--) {
        var game = session.games[g-1];
        if(game.status=='In Progress') {
            continue;
        }
        var gameTable=
            '<div class="col-sm-12 col-md-6">'
            +'<div class="card">'
                +'<div class="card-header">'
                    +'<div class="container">'
                        +'<div class="row">'
                            +'<div class="col text-start">'+game.name+'</div>'
                            +'<div class="col text-end">'
                                +(isLastGame?'<button type="button" class="btn btn-secondary py-0 editGame" onclick="editGame(\''+game.name+'\')">Edit</button>':'')
                            +'</div>'
                        +'</div>'
                    +'</div>'
                +'</div>'
                +'<div class="card-body p-0">'
                    +'<div class="container"><div class="row"><div class="col p-0">';
        gameTable += '<table class="table tabled-bordered border-primary table-striped">'
                            +'<thead>'
                                +'<tr>'
                                    +'<th class="text-start">Player</th>'
                                    +'<th>Points</th>'
                                    +'<th>Score</th>'
                                    +'<th>Credit</th>'
                                +'</tr>'
                            +'</thead>'
                            +'<tbody>';
        for(var c in game.scoreCards) {
            if(!game.scoreCards[c].active) {
                continue;
            }
            var card = game.scoreCards[c];
            if(isKittyPlayer(card.player)) {
                continue;
            }
            gameTable += ('<tr>'
                            +'<td style="text-align:left">'
                                +(game.winner == card.player.id?'<img src="./trophy-32.png" alt="Winner"/>':'')
                                +'  '+renderPlayerName(card.player)
                            +'</td>'
                            +'<td>'+(isEmpty(card.points)?'':card.points)+'</td>'
                            +'<td>'+(isEmpty(card.bonus)?'':card.bonus)+'</td>'
                            +'<td>'+card.gameCredit+'</td>'
                        +'</tr>');
        }
        gameTable += '</tbody></table>';
        gameTable += '</div></div></div></div></div></div>';
        parentElemGames.append(gameTable);
        isLastGame = false;
    }
}

function loadSessionDetails(sessionId, parentElemSummary, parentElemGames) {
    var session = getSessionForId(sessionId);
    $('#sessionDetails_section').attr('sid',session.id);
    loadSessionSummary(session, parentElemSummary);
    loadSessionGames(session, parentElemGames);
}

//From Nav Path
function viewDetailsOfSession(sessionId) {
    $('#container').attr('currentSection', 'sessionDetails_section');
    var session = getSessionForId(sessionId);
    $('#sessionDetails_title').empty();
    $('#sessionDetails_title').append(
            '<ol class="breadcrumb">'
                +'<li class="breadcrumb-item"><a href="#" onclick="goToHome()">Home</a></li>'
                +'<li class="breadcrumb-item"><a href="#" onclick="showSessionList()">Sessions</a></li>'
                +'<li class="breadcrumb-item active">'+session.name+'</li>'
            +'</ol>');

    loadSessionDetails(sessionId, $('#sessionDetails_summary'), $('#sessionDetails_games'));

    if(session.status == 'Open') {
        $('#sessionDetails_reopen').hide();
        $('#sessionDetails_play').show();
        $('#sessionDetails_section').removeClass('session-closed');
    } else {
        $('#sessionDetails_reopen').show();
        $('#sessionDetails_play').hide();
        $('#sessionDetails_section').addClass('session-closed');
    }
}

//From Session History
function viewSessionDetails() {
    var id = $(this).parents('tr').attr('id').replace('sessionList_','');
    viewDetailsOfSession(id);
}

//Details from Home
function viewCurrentSessionDetails() {
    viewDetailsOfSession(app.curSession.id);
}

var app = {
    nextPlayerId: 0,
    nextSessionId: 1,
    enableKitty: true,
    kittyPoints: 0,
    players : [],
    sessions: [],
    curSession: null
};

function goBackToSeesionList() {
    $('#container').attr('currentSection', 'sessionList_section');
}


/*
player
    id
    name
app
    curSession
    players[]
    sessions[]
sessiongamecredit

    name
    startTime
    endTime
    games[]
    curGame
game
    name
    scoreCards[]
scoreCard
    player
    bonus
    points
    credit
*/
