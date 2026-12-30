'use strict';

const libQ = require('kew');
const fs = require('fs-extra');
const vConf = require('v-conf');
const axios = require('axios');
const io = require('socket.io-client');

const BUTTON_COUNT = 12;
const DEFAULT_TITLE = 'HTTP Caller';
const ICON_ENABLED = '/albumart?sourceicon=user_interface/httpcaller/assets/http.png';
const ICON_DISABLED = '/albumart?sourceicon=user_interface/httpcaller/assets/nohttp.png';

module.exports = httpcaller;

function httpcaller(context) {
    this.context = context;
    this.commandRouter = this.context.coreCommand;
    this.logger = this.context.logger;
    this.configManager = this.context.configManager;
    this.lastPlaybackStatus = null;
}

httpcaller.prototype.onVolumioStart = function () {
    const configFile = this.commandRouter.pluginManager.getConfigurationFile(this.context, 'config.json');
    this.config = new vConf();
    this.config.loadFile(configFile);
    return libQ.resolve();
};

httpcaller.prototype.onStart = function () {
    this.loadI18nStrings();
    this.addBrowseSource();
    this.startPlaybackListener();
    return libQ.resolve();
};

httpcaller.prototype.onStop = function () {
    this.stopPlaybackListener();
    this.removeBrowseSource();
    return libQ.resolve();
};

// Watches Volumio's local WebSocket for Play/Pause/Stop state changes
httpcaller.prototype.startPlaybackListener = function () {
    this.socket = io.connect('http://localhost:3000');
    this.socket.on('pushState', state => {
        if (!state || !state.status) return;
        const currentStatus = state.status.toLowerCase();
        if (currentStatus === this.lastPlaybackStatus) return;

        const previousStatus = this.lastPlaybackStatus;
        this.lastPlaybackStatus = currentStatus;
        if (previousStatus === null) return; // Ignore initial boot snapshot

        for (let i = 1; i <= BUTTON_COUNT; i++) {
            if (this.config.get(`button${i}Enabled`) === true && (this.config.get(`button${i}Trigger`) || 'manual') === currentStatus) {
                this.logger.info(`[HTTPCaller] Auto-triggering Button ${i} on state: ${currentStatus}`);
                this.executeHttpCall(i);
            }
        }
    });
};

httpcaller.prototype.stopPlaybackListener = function () {
    if (this.socket) {
        this.socket.disconnect();
        this.socket = null;
    }
    this.lastPlaybackStatus = null;
};

httpcaller.prototype.getBrowseTitle = function () {
    const title = this.config.get('browseMenuTitle');
    return (title && title.trim() !== '') ? title : DEFAULT_TITLE;
};

httpcaller.prototype.addBrowseSource = function () {
    this.commandRouter.volumioAddToBrowseSources({
        name: this.getBrowseTitle(),
        uri: 'httpcaller',
        plugin_type: 'user_interface',
        plugin_name: 'httpcaller',
        albumart: ICON_DISABLED
    });
};

httpcaller.prototype.removeBrowseSource = function () {
    this.commandRouter.volumioRemoveToBrowseSources(this.getBrowseTitle());
};

httpcaller.prototype.executeHttpCall = function (buttonIndex) {
    const url = this.config.get(`button${buttonIndex}Call`);
    const action = this.config.get(`button${buttonIndex}Action`) || `Button ${buttonIndex}`;
    const method = (this.config.get(`button${buttonIndex}Method`) || 'GET').toUpperCase();
    const rawPayload = (this.config.get(`button${buttonIndex}Payload`) || '').trim();

    if (!url) {
        this.commandRouter.pushToastMessage('error', action, 'No URL configured');
        return libQ.resolve();
    }

    const requestConfig = { method, url, timeout: 5000 };
    if (method === 'POST' && rawPayload !== '') {
        try {
            requestConfig.data = JSON.parse(rawPayload);
            requestConfig.headers = { 'Content-Type': 'application/json' };
        } catch (e) {
            this.logger.error(`[HTTPCaller] Button ${buttonIndex} invalid JSON payload: ${e.message}`);
            this.commandRouter.pushToastMessage('error', `${action} Failed`, 'Invalid JSON payload');
            return libQ.resolve();
        }
    }

    axios(requestConfig)
        .then(res => {
            this.logger.info(`[HTTPCaller] Button ${buttonIndex} (${method} ${url}) succeeded: ${res.status}`);
            this.commandRouter.pushToastMessage('success', action, `${method} ${url}`);
        })
        .catch(err => {
            this.logger.error(`[HTTPCaller] Button ${buttonIndex} (${method} ${url}) failed: ${err.message}`);
            this.commandRouter.pushToastMessage('error', `${action} Failed`, err.message);
        });

    return libQ.resolve();
};

httpcaller.prototype.getConfigurationFiles = function () {
    return ['config.json'];
};

httpcaller.prototype.loadI18nStrings = function () {
    const languageCode = this.commandRouter.sharedVars.get('language_code');
    this.i18nStringsDefaults = fs.readJsonSync(`${__dirname}/i18n/strings_en.json`);
    try {
        this.i18nStrings = fs.readJsonSync(`${__dirname}/i18n/strings_${languageCode}.json`);
    } catch (e) {
        this.i18nStrings = this.i18nStringsDefaults;
    }
};

httpcaller.prototype.getI18nString = function (key) {
    return this.i18nStrings[key] !== undefined ? this.i18nStrings[key] : this.i18nStringsDefaults[key];
};

httpcaller.prototype.saveSettings = function (data) {
    this.removeBrowseSource();
    const newTitle = (data.browseMenuTitle && data.browseMenuTitle.trim() !== '') ? data.browseMenuTitle.trim() : DEFAULT_TITLE;
    this.config.set('browseMenuTitle', newTitle);

    for (let i = 1; i <= BUTTON_COUNT; i++) {
        const call = (data[`button${i}Call`] || '').trim();
        const action = (data[`button${i}Action`] || '').trim();
        const method = data[`button${i}Method`] ? data[`button${i}Method`].value : 'GET';
        const payload = (data[`button${i}Payload`] || '').trim();
        const trigger = data[`button${i}Trigger`] ? data[`button${i}Trigger`].value : 'manual';
        const isEnabled = Boolean(data[`button${i}Enabled`]) && call !== '' && action !== '';

        this.config.set(`button${i}Enabled`, isEnabled);
        this.config.set(`button${i}Call`, call);
        this.config.set(`button${i}Action`, action);
        this.config.set(`button${i}Method`, method);
        this.config.set(`button${i}Payload`, payload);
        this.config.set(`button${i}Trigger`, trigger);
    }

    this.addBrowseSource();
    this.commandRouter.pushToastMessage('success', this.getI18nString('SUCCESS_TITLE'), this.getI18nString('SUCCESS_MESSAGE'));
    return libQ.resolve();
};

httpcaller.prototype.getUIConfig = function () {
    const defer = libQ.defer();
    const langCode = this.commandRouter.sharedVars.get('language_code');
    const triggerLabels = { manual: 'Manual Click Only', play: 'Auto-Trigger on Play', pause: 'Auto-Trigger on Pause', stop: 'Auto-Trigger on Stop' };

    this.commandRouter.i18nJson(`${__dirname}/i18n/strings_${langCode}.json`, `${__dirname}/i18n/strings_en.json`, `${__dirname}/UIConfig.json`)
        .then(uiconf => {
            const content = uiconf.sections[0].content;
            const setField = (id, val) => { const item = content.find(el => el.id === id); if (item) item.value = val; };
            setField('browseMenuTitle', this.getBrowseTitle());

            for (let i = 1; i <= BUTTON_COUNT; i++) {
                const savedMethod = this.config.get(`button${i}Method`) || 'GET';
                const savedTrigger = this.config.get(`button${i}Trigger`) || 'manual';
                setField(`button${i}Enabled`, Boolean(this.config.get(`button${i}Enabled`)));
                setField(`button${i}Action`, this.config.get(`button${i}Action`) || '');
                setField(`button${i}Trigger`, { value: savedTrigger, label: triggerLabels[savedTrigger] || 'Manual Click Only' });
                setField(`button${i}Method`, { value: savedMethod, label: savedMethod });
                setField(`button${i}Call`, this.config.get(`button${i}Call`) || '');
                setField(`button${i}Payload`, this.config.get(`button${i}Payload`) || '');
            }
            defer.resolve(uiconf);
        })
        .fail(err => {
            this.logger.error(`[HTTPCaller] Failed to load UIConfig: ${err}`);
            defer.reject(new Error(err));
        });

    return defer.promise;
};

httpcaller.prototype.handleBrowseUri = function (uri) {
    const browseTitle = this.getBrowseTitle();

    if (uri !== 'httpcaller') {
        const match = uri.match(/^httpcaller\/call_(\d+)$/);
        const buttonIndex = match ? parseInt(match[1], 10) : null;
        if (!buttonIndex || buttonIndex < 1 || buttonIndex > BUTTON_COUNT) return libQ.reject(`Unknown httpcaller URI: ${uri}`);
        if (this.config.get(`button${buttonIndex}Enabled`) === true) this.executeHttpCall(buttonIndex);
    }

    const items = [];
    for (let i = 1; i <= BUTTON_COUNT; i++) {
        if (this.config.get(`button${i}Enabled`) === true) {
            items.push({ service: browseTitle, type: 'item-no-menu', title: this.config.get(`button${i}Action`), uri: `httpcaller/call_${i}`, albumart: ICON_ENABLED });
        }
    }

    if (items.length === 0) {
        items.push({ service: browseTitle, type: 'item-no-menu', title: 'No buttons enabled (configure in Plugin Settings)', uri: 'httpcaller', albumart: ICON_DISABLED });
    }

    return libQ.resolve({
        navigation: { prev: { uri: '/' }, lists: [{ title: browseTitle, availableListViews: ['list', 'grid'], items }] }
    });
};
