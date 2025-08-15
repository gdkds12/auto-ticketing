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
            return puppeteer.connect({ browserWSEndpoint, defaultViewport: null, protocolTimeout: 0 });
        } catch (error) {
            if (i < retries - 1) {
                log.addLog(`Connection attempt ${i + 1} failed. Retrying...`, sessionId);
                await new Promise(res => setTimeout(res, delay));
            } else {
                throw new Error("Could not connect to Chrome.");
            }
        }
    }
}

async function startTicketing(consertId, numberPerson, day, sessionId, notificationEmail) {
    let browser;
    let page;
    try {
        log.addLog("Connecting to the browser...", sessionId);
        browser = await connectToBrowser(sessionId);
        log.addLog("Successfully connected.", sessionId);

        const pages = await browser.pages();
        const targetUrl = `https://tickets.interpark.com/goods/${consertId}`;
        page = pages.find(p => p.url().startsWith(targetUrl));
        if (!page) throw new Error(`Ticketing page (${targetUrl}) not found.`);
        
        log.addLog("Ticketing page found. Starting automation.", sessionId);
        await page.bringToFront();

        await page.waitForSelector('.stickyWrap');
        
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
        log.addLog("Popup opened. Waiting for queue (up to 60 mins)...", sessionId);

        await popupPage.waitForSelector('#divBookSeat', { timeout: 3600000 });
        log.addLog("Seat selection page loaded!", sessionId);

        let iframeWindow = await popupPage.$('iframe[id="ifrmSeat"]');
        if (!iframeWindow) throw new Error("Seat selection iframe (ifrmSeat) not found.");
        let frame = await iframeWindow.contentFrame();

        // --- The Ultimate Ticket Scanning Loop ---
        log.addLog("Starting the ultimate seat scanning loop. This will run indefinitely until a seat is found.", sessionId);
        
        while (true) {
            try {
                // 1. Get the seat detail frame
                await frame.waitForSelector('#ifrmSeatDetail', { timeout: 10000 });
                let detailFrame = await (await frame.$('#ifrmSeatDetail')).contentFrame();

                // 2. Get all clickable zones/areas
                const zones = await detailFrame.$$('map > area');
                if (zones.length === 0) {
                    log.addLog("No seating zones found on the map. Checking for direct seats...", sessionId);
                    // This handles cases where there's no map, just seats
                } else {
                    log.addLog(`Found ${zones.length} zones to scan.`, sessionId);
                    // 3. Loop through each zone
                    for (let i = 0; i < zones.length; i++) {
                        const currentZone = (await detailFrame.$$('map > area'))[i];
                        const zoneTitle = await currentZone.evaluate(el => el.getAttribute('title'));
                        log.addLog(`Scanning zone: ${zoneTitle}...`, sessionId);
                        await currentZone.click();
                        await new Promise(r => setTimeout(r, 250 + Math.random() * 250)); // Short delay
                    }
                }

                // 4. Check for available seats in the current view
                const seatArr = await detailFrame.$$('span[class="SeatN"]');
                if (seatArr.length > 0) {
                    log.addLog(`[SUCCESS] Found ${seatArr.length} available seat(s)! Selecting...`, sessionId);
                    for (let i = 0; i < numberPerson; i++) {
                        if (i >= seatArr.length) break;
                        await seatArr[i].click();
                        log.addLog(`Seat ${i + 1} selected.`, sessionId);
                    }

                    await frame.click('#NextStepLink'); // Use ID for reliability
                    log.addLog("Seat selection complete.", sessionId);
                    
                    const supabase = require('./log.js').getSupabase(); // Get supabase instance from log module
                    await supabase.from('logs').insert({
                        session_id: sessionId,
                        level: 'SUCCESS',
                        message: `Successfully secured ${numberPerson} seat(s) for product ${consertId}.`,
                        notification_email: notificationEmail
                    });
                    
                    log.addLog("Manual captcha input required!", sessionId);
                    return; // Exit the function successfully
                }

                // 5. If no seats, go back and repeat
                log.addLog("No seats found. Reloading seat frame to scan again.", sessionId);
                await frame.goto(frame.url());
                await new Promise(r => setTimeout(r, 500 + Math.random() * 1000));

            } catch (error) {
                log.addErrorLog(`Scanner loop interrupted (e.g., by captcha). Recovering... Error: ${error.message}`, sessionId);
                await new Promise(r => setTimeout(r, 2000)); // Wait for user to solve captcha
                // Attempt to reload the main seat frame to reset the state
                try { await frame.goto(frame.url()); } catch (e) {}
            }
        }
    } catch (e) {
        log.addErrorLog(`Automation failed: ${e.message}`, sessionId);
        if (page) {
            const screenshotPath = path.join(__dirname, '..', 'automation_error.png');
            await page.screenshot({ path: screenshotPath });
            log.addErrorLog(`Screenshot saved to '${screenshotPath}'.`, sessionId);
        }
    } finally {
        // The browser connection is now intentionally kept open for the user
        // to complete the final steps (captcha, payment).
        log.addLog("Automation loop finished. Handing over control to the user.", sessionId);
        if (browser) {
            await browser.disconnect();
        }
    }
}

module.exports = {
    startTicketing
};
