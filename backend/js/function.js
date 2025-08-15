const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());
const path = require('path');
const log = require('./log.js');
const http = require('http');

async function connectToBrowser(sessionId, retries = 5, delay = 1000) {
    for (let i = 0; i < retries; i++) {
        try {
            const browserWSEndpoint = await new Promise((resolve, reject) => {
                const options = { hostname: '127.0.0.1', port: 9222, path: '/json/version', method: 'GET' };
                const req = http.request(options, res => {
                    let data = '';
                    res.on('data', chunk => data += chunk);
                    res.on('end', () => {
                        try {
                            const info = JSON.parse(data);
                            if (!info.webSocketDebuggerUrl) return reject(new Error("Could not find browser's debugging URL."));
                            resolve(info.webSocketDebuggerUrl);
                        } catch (e) { reject(e); }
                    });
                });
                req.on('error', reject);
                req.end();
            });
            return puppeteer.connect({ browserWSEndpoint, defaultViewport: null });
        } catch (error) {
            if (i < retries - 1) {
                log.addLog(`Connection attempt ${i + 1} failed. Retrying in ${delay / 1000}s...`, sessionId);
                await new Promise(res => setTimeout(res, delay));
            } else {
                log.addErrorLog("All connection attempts failed.", sessionId);
                throw new Error("Could not connect to Chrome. Ensure the Chrome window launched by the app is still open.");
            }
        }
    }
}

async function startTicketing(consertId, numberPerson, day, sessionId) {
    let browser;
    let page;
    try {
        log.addLog("Connecting to the running Chrome browser...", sessionId);
        browser = await connectToBrowser(sessionId);
        log.addLog("Successfully connected to the browser.", sessionId);

        const pages = await browser.pages();
        const targetUrl = `https://tickets.interpark.com/goods/${consertId}`;
        page = pages.find(p => p.url().startsWith(targetUrl));

        if (!page) {
            throw new Error(`Ticketing page (${targetUrl}) not found. Please ensure you have the correct page open.`);
        }
        
        log.addLog("Ticketing page found. Starting automation.", sessionId);
        await page.bringToFront();

        const ticketSelector = '.stickyWrap';
        await page.waitForSelector(ticketSelector);
        
        let mutedDayLength = (await page.$$('.muted')).length;
        let dayCalculate = mutedDayLength + Number(day);
        const daySelector = `#productSide > div > div.sideMain > div.sideContainer.containerTop.sideToggleWrap > div.sideContent.toggleCalendar > div > div > div > div > ul:nth-child(3) > li:nth-child(${dayCalculate})`;
        await page.waitForSelector(daySelector);
        await page.click(daySelector);
        log.addLog("Date selected.", sessionId);

        const buttonSelector = '#productSide > div > div.sideBtnWrap > a.sideBtn.is-primary';
        await page.click(buttonSelector);
        const newPagePromise = new Promise(x => browser.once('targetcreated', async target => x(await target.page())));
        log.addLog("Booking button clicked. Waiting for popup...", sessionId);
        
        let popupPage = await newPagePromise;
        log.addLog("Popup window opened. Waiting for the queue to pass (up to 60 minutes)...", sessionId);

        await popupPage.waitForSelector('#divBookSeat', { timeout: 3600000 });
        log.addLog("Seat selection page loaded successfully!", sessionId);

        let iframeWindow = await popupPage.$('iframe[id="ifrmSeat"]');
        if (!iframeWindow) throw new Error("Seat selection iframe (ifrmSeat) not found.");
        let frame = await iframeWindow.contentFrame();

        while (true) {
            try {
                await frame.waitForSelector('#ifrmSeatDetail', { timeout: 10000 });
                let detailFrame = await (await frame.$('#ifrmSeatDetail')).contentFrame();

                const seatArr = await detailFrame.$$('span[class="SeatN"]');

                if (seatArr.length > 0) {
                    log.addLog(`[SUCCESS] Found ${seatArr.length} available seat(s)! Attempting to select...`, sessionId);
                    
                    for (let i = 0; i < numberPerson; i++) {
                        if(i >= seatArr.length) {
                            log.addErrorLog(`Not enough seats. Only ${seatArr.length} available.`, sessionId);
                            break;
                        }
                        await seatArr[i].click();
                        log.addLog(`Seat ${i + 1} selected.`, sessionId);
                    }

                    await frame.click('body > form:nth-child(2) > div > div.contWrap > div.seatR > div > div.btnWrap > a');
                    log.addLog("Seat selection complete.", sessionId);
                    log.addLog("Please enter the captcha manually!", sessionId);
                    
                    break; 
                } else {
                    log.addLog("No available seats. Refreshing seat list and retrying...", sessionId);
                    await new Promise(r => setTimeout(r, 500 + Math.random() * 1000));
                    await frame.goto(frame.url());
                }
            } catch (error) {
                log.addErrorLog(`An error occurred during seat selection. Retrying... Error: ${error.message}`, sessionId);
                await new Promise(r => setTimeout(r, 1000));
                try {
                    await frame.goto(frame.url());
                } catch (refreshError) {
                    log.addErrorLog(`Failed to refresh seat frame: ${refreshError.message}`, sessionId);
                }
            }
        }

    } catch (e) {
        log.addErrorLog(`Automation failed: ${e.message}`, sessionId);
        if (page) {
            const screenshotPath = path.join(__dirname, '..', 'automation_error.png');
            await page.screenshot({ path: screenshotPath });
            log.addErrorLog(`Screenshot of the error has been saved to '${screenshotPath}'.`, sessionId);
        }
    } finally {
        if (browser) {
            await browser.disconnect();
            log.addLog("Disconnected from the browser.", sessionId);
        }
    }
}

module.exports = {
    startTicketing
};