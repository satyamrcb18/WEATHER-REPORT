// Initialize Lucide icons on initial load
lucide.createIcons();

// Elements Selection
const cityInput = document.getElementById('city');
const refreshBtn = document.getElementById('refresh-btn');
const gpsBtn = document.getElementById('gps-btn');
const errorMsg = document.getElementById('error-message');
const alertBanner = document.getElementById('weather-alert-banner');
const alertText = document.getElementById('weather-alert-text');
const closeAlertBtn = document.getElementById('close-alert-btn');
const outfitText = document.getElementById('outfit-text');
const travelText = document.getElementById('travel-text');
const tomorrowSummaryText = document.getElementById('tomorrow-summary-text');
const agriIrrigationText = document.getElementById('agri-irrigation-text');
const agriPestText = document.getElementById('agri-pest-text');
const fitnessTrainingText = document.getElementById('fitness-training-text');
const fitnessHydrationText = document.getElementById('fitness-hydration-text');
const evBatteryText = document.getElementById('ev-battery-text');
const evAcText = document.getElementById('ev-ac-text');

const locationEl = document.getElementById('location');
const weatherIcon = document.getElementById('weather-icon');
const weatherDesc = document.getElementById('weather-desc');
const temperatureEl = document.getElementById('temperature');
const humidityEl = document.getElementById('humidity');
const feelsLikeEl = document.getElementById('feels-like-temp');
const windSpeedEl = document.getElementById('wind');
const sunriseEl = document.getElementById('sunrise');
const sunsetEl = document.getElementById('sunset');
const uvIndexEl = document.getElementById('uv-index');
const themeToggle = document.getElementById('theme-toggle');
const aqiBadge = document.getElementById('aqi-badge');
const aqiValueEl = document.getElementById('aqi-value');
const weatherAnimContainer = document.getElementById('weather-animations');

const hourlyContainer = document.getElementById('hourly-container');
const dailyContainer = document.getElementById('daily-container');

// Theme Management
let isDarkTheme = localStorage.getItem('theme') === 'dark';

function updateTheme(dark) {
  if (dark) {
    document.body.setAttribute('data-theme', 'dark');
    themeToggle.innerHTML = '<i data-lucide="sun"></i>';
  } else {
    document.body.removeAttribute('data-theme');
    themeToggle.innerHTML = '<i data-lucide="moon"></i>';
  }
  lucide.createIcons();
  localStorage.setItem('theme', dark ? 'dark' : 'light');
}

// Initial Theme Set
updateTheme(isDarkTheme);

themeToggle.addEventListener('click', () => {
  isDarkTheme = !isDarkTheme;
  updateTheme(isDarkTheme);
  
  if (window.forecastChartInstance) {
      window.forecastChartInstance.options.scales.x.ticks.color = isDarkTheme ? '#94a3b8' : '#475569';
      window.forecastChartInstance.options.plugins.tooltip.backgroundColor = isDarkTheme ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.9)';
      window.forecastChartInstance.options.plugins.tooltip.titleColor = isDarkTheme ? '#f8fafc' : '#0f172a';
      window.forecastChartInstance.options.plugins.tooltip.bodyColor = isDarkTheme ? '#94a3b8' : '#475569';
      window.forecastChartInstance.update();
  }
});

// Weather Code Mapping (WMO codes)
function getWeatherDetails(code) {
  if (code === 0) return { icon: 'sun', text: 'Clear Sky', bg: 'weather-clear' };
  if (code === 1 || code === 2 || code === 3) return { icon: 'cloud', text: 'Partly Cloudy', bg: 'weather-cloudy' };
  if (code >= 45 && code <= 48) return { icon: 'cloud-fog', text: 'Foggy', bg: 'weather-cloudy' };
  if (code >= 51 && code <= 67) return { icon: 'cloud-rain', text: 'Rain', bg: 'weather-rain' };
  if (code >= 71 && code <= 77) return { icon: 'snowflake', text: 'Snow', bg: 'weather-cloudy' };
  if (code >= 80 && code <= 82) return { icon: 'cloud-lightning', text: 'Rain Showers', bg: 'weather-rain' };
  if (code >= 95 && code <= 99) return { icon: 'cloud-lightning', text: 'Thunderstorm', bg: 'weather-rain' };
  return { icon: 'cloud', text: 'Unknown', bg: '' };
}

// AQI Level Mapping
function getAQIDetails(aqi) {
  if (aqi == null) return { text: 'Unknown', class: 'aqi-unknown' };
  if (aqi <= 50) return { text: 'Good', class: 'aqi-good' };
  if (aqi <= 100) return { text: 'Moderate', class: 'aqi-moderate' };
  if (aqi <= 150) return { text: 'Unhealthy for Sensitive Groups', class: 'aqi-sensitive' };
  if (aqi <= 200) return { text: 'Unhealthy', class: 'aqi-unhealthy' };
  if (aqi <= 300) return { text: 'Very Unhealthy', class: 'aqi-very-unhealthy' };
  return { text: 'Hazardous', class: 'aqi-hazardous' };
}

// Time Formatter handles ISO strings, AM/PM strings, and Unix timestamps
function formatTime(timeData) {
  if (!timeData) return '--:--';

  // 1. String already formatted with AM/PM (e.g. "05:38 AM" or "6:15 PM")
  if (typeof timeData === 'string' && (timeData.includes('AM') || timeData.includes('PM') || timeData.includes('am') || timeData.includes('pm'))) {
    return timeData.trim();
  }

  // 2. ISO String with 'T' (e.g. "2026-07-25T05:38" or "2026-07-25T18:45")
  if (typeof timeData === 'string' && timeData.includes('T')) {
    const timePart = timeData.split('T')[1]?.slice(0, 5);
    if (timePart && timePart.includes(':')) {
      const [hStr, mStr] = timePart.split(':');
      let hours = parseInt(hStr, 10);
      const minutes = mStr || '00';
      if (!isNaN(hours)) {
        const period = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        const displayHours = hours.toString().padStart(2, '0');
        return `${displayHours}:${minutes} ${period}`;
      }
    }
  }

  // 3. Handle 24-hr time string "HH:MM"
  if (typeof timeData === 'string' && /^\d{1,2}:\d{2}$/.test(timeData.trim())) {
    const [hStr, mStr] = timeData.trim().split(':');
    let hours = parseInt(hStr, 10);
    const period = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const displayHours = hours.toString().padStart(2, '0');
    return `${displayHours}:${mStr} ${period}`;
  }

  // 4. Handle Unix timestamp or standard JS Date
  let date;
  if (typeof timeData === 'number') {
    date = new Date(timeData * 1000);
  } else {
    date = new Date(timeData);
  }
  if (!isNaN(date.getTime())) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  return timeData;
}

// Format Day for Daily Forecast
function formatDay(dateString) {
  if (!dateString) return 'Day';
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return 'Day';
  return date.toLocaleDateString([], { weekday: 'short' });
}

// Global canvas animation variables
let canvasAnimationId = null;
let particles = [];

function applyWeatherAnimations(weatherBg) {
  const canvas = document.getElementById('bg-canvas');
  if (!canvas) return;
  
  const ctx = canvas.getContext('2d');
  
  // Resize canvas to full screen
  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  
  window.removeEventListener('resize', resizeCanvas);
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Cancel any existing animation
  if (canvasAnimationId) cancelAnimationFrame(canvasAnimationId);
  particles = [];

  // Generate initial particles based on weather
  if (weatherBg === 'weather-rain') {
    for (let i = 0; i < 150; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        speed: Math.random() * 15 + 10,
        length: Math.random() * 20 + 20,
        width: Math.random() * 2 + 1,
        opacity: Math.random() * 0.5 + 0.2
      });
    }
  } else if (weatherBg === 'weather-cloudy') {
    for (let i = 0; i < 6; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height * 0.5,
        radius: Math.random() * 150 + 100,
        speed: (Math.random() * 0.5 + 0.1) * (Math.random() < 0.5 ? 1 : -1),
        opacity: Math.random() * 0.15 + 0.05
      });
    }
  } else if (weatherBg === 'weather-clear') {
    for (let i = 0; i < 40; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        radius: Math.random() * 4 + 1,
        speedY: -(Math.random() * 1 + 0.5),
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: Math.random() * 0.05 + 0.01,
        opacity: Math.random() * 0.4 + 0.1
      });
    }
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (weatherBg === 'weather-rain') {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.6)';
      ctx.lineCap = 'round';
      particles.forEach(p => {
        ctx.lineWidth = p.width;
        ctx.globalAlpha = p.opacity;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.speed * 0.2, p.y + p.length);
        ctx.stroke();

        p.y += p.speed;
        p.x -= p.speed * 0.2;

        if (p.y > canvas.height) {
          p.y = -p.length;
          p.x = Math.random() * canvas.width + 50;
        }
      });
      ctx.globalAlpha = 1.0;
    } 
    else if (weatherBg === 'weather-cloudy') {
      particles.forEach(p => {
        const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
        const color = isDarkTheme ? '200, 200, 220' : '255, 255, 255';
        gradient.addColorStop(0, `rgba(${color}, ${p.opacity})`);
        gradient.addColorStop(1, `rgba(${color}, 0)`);
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        p.x += p.speed;
        if (p.x - p.radius > canvas.width) p.x = -p.radius;
        if (p.x + p.radius < 0) p.x = canvas.width + p.radius;
      });
    }
    else if (weatherBg === 'weather-clear') {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
      particles.forEach(p => {
        ctx.globalAlpha = p.opacity;
        ctx.beginPath();
        ctx.arc(p.x + Math.sin(p.wobble) * 20, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        p.y += p.speedY;
        p.wobble += p.wobbleSpeed;

        if (p.y < -10) {
          p.y = canvas.height + 10;
          p.x = Math.random() * canvas.width;
        }
      });
      ctx.globalAlpha = 1.0;
    }

    canvasAnimationId = requestAnimationFrame(render);
  }

  render();
}

function updateSmartAdvisors(temp, weatherBg, aqi, uvIndex, humidity) {
  // 1. OUTFIT & TRAVEL
  let outfit = "Wear comfortable casual clothing.";
  let travel = "Good day for normal outdoor activities.";

  if (temp >= 35) {
    outfit = "Extreme heat! Wear light, loose cotton fabrics and sunglasses.";
  } else if (temp >= 25 && temp < 35) {
    outfit = "Warm weather. T-shirts and comfortable summer wear are ideal.";
  } else if (temp >= 15 && temp < 25) {
    outfit = "Pleasant weather. A light jacket or long-sleeve shirt is perfect.";
  } else if (temp >= 5 && temp < 15) {
    outfit = "Chilly outside! Layer up with a warm sweater or jacket.";
  } else {
    outfit = "Freezing cold! Wear heavy winter layers, gloves, and a beanie.";
  }

  if (weatherBg === 'weather-rain') {
    travel = "It's raining! Don't forget your umbrella, raincoat, and waterproof shoes.";
    outfit += " Avoid easily soakable fabrics.";
  } else if (weatherBg === 'weather-cloudy') {
    travel = "Overcast day. Good for travel, but keeping a pocket umbrella handy is smart.";
  } else if (weatherBg === 'weather-clear' && temp >= 30) {
    travel = "Sunny and hot. Carry a water bottle, apply sunscreen, and stay in the shade.";
  } else if (weatherBg === 'weather-clear') {
    travel = "Clear skies! Excellent condition for outdoor travel and activities.";
  }

  if (aqi > 150) {
    travel += " Air quality is unhealthy. Wearing an N95 mask is strongly recommended.";
  }

  // 2. AGRI-SMART CROP ADVICE
  let irrigation = "Standard irrigation cycle recommended.";
  let pest = "Normal conditions for pest management.";

  if (weatherBg === 'weather-rain') {
    irrigation = "Halt irrigation: Natural rainfall expected.";
    pest = "Delay pesticide spray to prevent wash-off.";
  } else if (temp > 35 && humidity < 40) {
    irrigation = "Heat stress risk: Deep morning/evening watering needed.";
  } else if (temp < 10) {
    irrigation = "Reduce watering; monitor for frost damage.";
  }

  if (humidity > 80 && temp > 20) {
    pest = "High fungal disease risk due to high humidity. Monitor closely.";
  }

  // 3. FITNESS & OUTDOOR RUNNING
  let training = "Great weather for outdoor workouts!";
  let hydration = "Maintain normal hydration.";

  if (aqi > 150) {
    training = "Hazardous air quality. Shift strictly to indoor workouts.";
  } else if (temp > 35) {
    training = "Extreme heat. Run only during early mornings or indoors.";
    hydration = "High dehydration risk. Carry electrolyte water.";
  } else if (temp < 5) {
    training = "Freezing conditions. Do proper dynamic warm-ups.";
  } else if (weatherBg === 'weather-rain') {
    training = "Slippery paths. Consider indoor cardio or wear trail runners.";
  }
  
  if (uvIndex >= 8 && weatherBg === 'weather-clear') {
    training += " High UV index. Wear UPF clothing and sunglasses.";
  }

  // 4. EV BATTERY EFFICIENCY
  let battery = "Optimal battery chemistry conditions.";
  let ac = "Expected normal climate control energy consumption.";

  if (temp > 35) {
    battery = "Battery thermal limits active. Range may drop by 10-15%.";
    ac = "High AC usage will strongly impact range. Optimize cabin pre-cooling.";
  } else if (temp < 10) {
    battery = "Cold weather warning. Lithium cells lose efficiency; range drops up to 20%.";
    ac = "Heavy heater usage expected. Use seat warmers to save energy.";
  }

  if (outfitText) outfitText.textContent = outfit;
  if (travelText) travelText.textContent = travel;
  if (agriIrrigationText) agriIrrigationText.textContent = irrigation;
  if (agriPestText) agriPestText.textContent = pest;
  if (fitnessTrainingText) fitnessTrainingText.textContent = training;
  if (fitnessHydrationText) fitnessHydrationText.textContent = hydration;
  if (evBatteryText) evBatteryText.textContent = battery;
  if (evAcText) evAcText.textContent = ac;
}

async function fetchWeather(lat = null, lon = null) {
  refreshBtn.classList.add('loading');
  errorMsg.textContent = '';

  // Reset fields to loading state
  temperatureEl.textContent = '--';
  humidityEl.textContent = '--%';
  feelsLikeEl.textContent = '--';
  windSpeedEl.textContent = '-- km/h';
  sunriseEl.textContent = '--:--';
  sunsetEl.textContent = '--:--';
  if (uvIndexEl) uvIndexEl.textContent = '--';
  if (aqiBadge) aqiBadge.style.display = 'none';
  if (alertBanner) alertBanner.style.display = 'none';
  if (outfitText) outfitText.textContent = '--';
  if (travelText) travelText.textContent = '--';
  if (agriIrrigationText) agriIrrigationText.textContent = '--';
  if (agriPestText) agriPestText.textContent = '--';
  if (fitnessTrainingText) fitnessTrainingText.textContent = '--';
  if (fitnessHydrationText) fitnessHydrationText.textContent = '--';
  if (evBatteryText) evBatteryText.textContent = '--';
  if (evAcText) evAcText.textContent = '--';
  if (tomorrowSummaryText) tomorrowSummaryText.textContent = "Analyzing tomorrow's weather...";
  hourlyContainer.innerHTML = '';
  dailyContainer.innerHTML = '';

  try {
   let url;
if (lat !== null && lon !== null) {
    url = `/weather?lat=${lat}&lon=${lon}`;
    cityInput.value = '';
} else {
    const city = cityInput.value || "Delhi";
    url = `/weather?city=${encodeURIComponent(city)}`;
}

    const response = await fetch(url);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || `Failed to fetch weather data (Status: ${response.status})`);
    }

    console.log("Backend Weather Data:", data);

    // Delay for smooth layout transition feeling
    setTimeout(() => {
      // Basic Info
      locationEl.textContent = data.city.charAt(0).toUpperCase() + data.city.slice(1);

      const now = new Date();
      document.getElementById('current-date').textContent = now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

      temperatureEl.textContent = Math.round(data.temperature);
      humidityEl.textContent = `${data.humidity}%`;

      // Fallbacks handle absolute key match
      feelsLikeEl.textContent = Math.round(data.feelsLike || data.feels_like || data.temperature);
      windSpeedEl.textContent = `${data.windSpeed || data.wind || 0} km/h`;

      sunriseEl.textContent = formatTime(data.sunrise);
      sunsetEl.textContent = formatTime(data.sunset);

      if (uvIndexEl) uvIndexEl.textContent = data.uv_index || data.uvIndex || '0';

      // Weather Icon & Background
      const weatherInfo = getWeatherDetails(data.weatherCode !== undefined ? data.weatherCode : data.weather_code);
      weatherDesc.textContent = weatherInfo.text;
      weatherIcon.setAttribute('data-lucide', weatherInfo.icon);

      // Apply background theme classes safely
      document.body.className = weatherInfo.bg;
      applyWeatherAnimations(weatherInfo.bg);
      
      // Update AQI Badge
      if (data.aqi != null && aqiBadge && aqiValueEl) {
        const aqiInfo = getAQIDetails(data.aqi);
        aqiValueEl.textContent = `${data.aqi} - ${aqiInfo.text}`;
        aqiBadge.className = `glass-card metric-card ${aqiInfo.class}`;
        aqiBadge.style.display = 'flex';
      } else if (aqiBadge) {
        aqiBadge.style.display = 'none';
      }

      // Render Hourly Forecast
      if (data.hourly && data.hourly.length > 0) {
        const currentHour = now.getHours();
        let startIndex = data.hourly.findIndex(h => {
          const hDate = new Date(h.time);
          return !isNaN(hDate.getTime()) && hDate.getHours() >= currentHour;
        });
        if (startIndex === -1 || startIndex + 6 > data.hourly.length) {
          startIndex = Math.max(0, data.hourly.length - 6);
        }
        const upcomingHours = data.hourly.slice(startIndex, startIndex + 6);

        upcomingHours.forEach(hour => {
          const hourDiv = document.createElement('div');
          hourDiv.className = 'hourly-item';
          const hInfo = getWeatherDetails(hour.weather_code !== undefined ? hour.weather_code : hour.weatherCode);
          hourDiv.innerHTML = `
            <span class="time">${formatTime(hour.time)}</span>
            <i data-lucide="${hInfo.icon}" class="small-icon"></i>
            <span class="temp">${Math.round(hour.temperature)}°</span>
          `;
          hourlyContainer.appendChild(hourDiv);
        });
      }

      // Render Daily Forecast
      if (data.daily && data.daily.length > 0) {
        data.daily.forEach(day => {
          const dayDiv = document.createElement('div');
          dayDiv.className = 'daily-item';
          const dInfo = getWeatherDetails(day.weather_code !== undefined ? day.weather_code : day.weatherCode);
          dayDiv.innerHTML = `
            <span class="day">${formatDay(day.date || day.time)}</span>
            <div class="daily-temp">
              <i data-lucide="${dInfo.icon}" class="small-icon"></i>
              <span>${Math.round(day.min_temp || day.temp_min || 0)}°</span>
              <div class="temp-bar-bg"><div class="temp-bar"></div></div>
              <span>${Math.round(day.max_temp || day.temp_max || 0)}°</span>
            </div>
          `;
          dailyContainer.appendChild(dayDiv);
        });
      }

      // Trend Chart Rendering (Chart.js)
      if (data.daily && data.daily.length >= 2) {
        const chartCanvas = document.getElementById('forecastChart');
        if (chartCanvas) {
          const ctxChart = chartCanvas.getContext('2d');
          const maxDays = Math.min(data.daily.length, 7);
          const maxTemps = data.daily.slice(0, maxDays).map(day => Math.round(day.max_temp || day.temp_max || 0));
          const dates = data.daily.slice(0, maxDays).map(day => formatDay(day.date || day.time));

          if (window.forecastChartInstance) {
            window.forecastChartInstance.destroy();
          }

          const gradientFill = ctxChart.createLinearGradient(0, 0, 0, 200);
          gradientFill.addColorStop(0, isDarkTheme ? 'rgba(96, 165, 250, 0.4)' : 'rgba(59, 130, 246, 0.4)');
          gradientFill.addColorStop(1, isDarkTheme ? 'rgba(96, 165, 250, 0.0)' : 'rgba(59, 130, 246, 0.0)');

          window.forecastChartInstance = new Chart(ctxChart, {
            type: 'line',
            data: {
              labels: dates,
              datasets: [{
                label: 'Max Temp (°C)',
                data: maxTemps,
                borderColor: isDarkTheme ? '#60a5fa' : '#3b82f6',
                backgroundColor: gradientFill,
                borderWidth: 3,
                pointBackgroundColor: isDarkTheme ? '#1e40af' : '#ffffff',
                pointBorderColor: isDarkTheme ? '#60a5fa' : '#3b82f6',
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6,
                fill: true,
                tension: 0.4 // Creates the smooth curved line
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { display: false },
                tooltip: {
                  mode: 'index',
                  intersect: false,
                  backgroundColor: isDarkTheme ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.9)',
                  titleColor: isDarkTheme ? '#f8fafc' : '#0f172a',
                  bodyColor: isDarkTheme ? '#94a3b8' : '#475569',
                  borderColor: isDarkTheme ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)',
                  borderWidth: 1,
                  padding: 10,
                  displayColors: false
                }
              },
              scales: {
                x: {
                  grid: { display: false, drawBorder: false },
                  ticks: { color: isDarkTheme ? '#94a3b8' : '#475569', font: { family: 'Poppins', size: 12 } }
                },
                y: {
                  display: false,
                  suggestedMin: Math.min(...maxTemps) - 5,
                  suggestedMax: Math.max(...maxTemps) + 5
                }
              },
              interaction: {
                mode: 'nearest',
                axis: 'x',
                intersect: false
              }
            }
          });
        }
      }

      // Severe Weather Alert Logic
      let alerts = [];
      if (data.temperature > 40) {
        alerts.push(`Extreme Heat: ${Math.round(data.temperature)}°C`);
      }
      if (data.aqi > 300) {
        alerts.push(`Hazardous Air Quality (AQI: ${data.aqi})`);
      }
      
      if (alerts.length > 0 && alertBanner && alertText) {
        alertText.textContent = "WARNING: " + alerts.join(' | ');
        alertBanner.style.display = 'flex';
      }

      // Update SMART Advisors
      updateSmartAdvisors(data.temperature, weatherInfo.bg, data.aqi, data.uv_index || data.uvIndex, data.humidity);

      // Smart Tomorrow Forecast Summary Logic
      if (data.daily && data.daily.length >= 2 && tomorrowSummaryText) {
        const todayMax = data.daily[0].max_temp || data.daily[0].temp_max || 0;
        const tomorrowMax = data.daily[1].max_temp || data.daily[1].temp_max || 0;
        
        const todayCode = data.daily[0].weather_code !== undefined ? data.daily[0].weather_code : data.daily[0].weatherCode;
        const tomorrowCode = data.daily[1].weather_code !== undefined ? data.daily[1].weather_code : data.daily[1].weatherCode;
        
        const todayInfo = getWeatherDetails(todayCode);
        const tomorrowInfo = getWeatherDetails(tomorrowCode);

        let tempDiff = Math.abs(Math.round(tomorrowMax - todayMax));
        let insight = "Tomorrow will be ";

        if (tempDiff <= 1) {
          insight += "about the same temperature as today";
        } else if (tomorrowMax > todayMax) {
          insight += `${tempDiff}°C warmer than today`;
        } else {
          insight += `${tempDiff}°C cooler than today`;
        }

        if (todayInfo.text !== tomorrowInfo.text) {
          insight += `, with conditions shifting from ${todayInfo.text.toLowerCase()} to ${tomorrowInfo.text.toLowerCase()}.`;
        } else {
          insight += ` and will continue to be ${tomorrowInfo.text.toLowerCase()}.`;
        }

        tomorrowSummaryText.textContent = insight;
      }

      // Re-render all icons generated dynamically
      lucide.createIcons();
      refreshBtn.classList.remove('loading');
    }, 500);

  } catch (error) {
    console.error('Error fetching weather data:', error);
    setTimeout(() => {
      errorMsg.textContent = error.message || 'Failed to fetch weather data.';
      refreshBtn.classList.remove('loading');
      document.body.className = '';
    }, 500);
  }
}

// Event Listeners setup
refreshBtn.addEventListener('click', () => fetchWeather());

if (closeAlertBtn) {
  closeAlertBtn.addEventListener('click', () => {
    if (alertBanner) alertBanner.style.display = 'none';
  });
}

gpsBtn.addEventListener('click', () => {
  if (navigator.geolocation) {
    refreshBtn.classList.add('loading');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        fetchWeather(position.coords.latitude, position.coords.longitude);
      },
      (error) => {
        refreshBtn.classList.remove('loading');
        errorMsg.textContent = 'Unable to retrieve your location.';
        console.error('Geolocation Error:', error);
      }
    );
  } else {
    errorMsg.textContent = 'Geolocation is not supported by your browser.';
  }
});

cityInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    fetchWeather();
  }
});

// Run automatically on load
document.addEventListener('DOMContentLoaded', () => fetchWeather());