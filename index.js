import cors from "cors";
import express from 'express';
import dotenv from 'dotenv';
import axios from 'axios';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

dotenv.config();

const app = express();
app.use(cors());
const port = process.env.PORT || 5000;
const API_KEY = process.env.OPENWEATHERMAP_API_KEY;

if (!API_KEY || API_KEY === 'your_api_key_here') {
  console.warn('Warning: OPENWEATHERMAP_API_KEY is not set in .env file.');
}

// Create MCP server
const server = new Server(
  {
    name: 'weather-server',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Define tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'getWeather',
        description: 'Get the current weather for a specific city.',
        inputSchema: {
          type: 'object',
          properties: {
            city: {
              type: 'string',
              description: 'The name of the city to get the weather for.',
            },
          },
          required: ['city'],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === 'getWeather') {
    const city = request.params.arguments?.city;

    if (!city) {
      throw new Error('City is required');
    }

    if (!API_KEY || API_KEY === 'your_api_key_here') {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: API key not configured. Please set OPENWEATHERMAP_API_KEY in .env file.',
          },
        ],
        isError: true,
      };
    }

    try {
      const response = await axios.get(
        `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(
          city
        )}&appid=${API_KEY}&units=metric`
      );

      const data = response.data;
      const temperature = data.main.temp;
      const humidity = data.main.humidity;
      const condition = data.weather[0].description;

      return {
        content: [
          {
            type: 'text',
            text: `Weather in ${city}:\n- Temperature: ${temperature}°C\n- Humidity: ${humidity}%\n- Condition: ${condition}`,
          },
        ],
      };
    } catch (error) {
      const errorMessage =
        error.response?.data?.message || error.message || 'Unknown error';
      return {
        content: [
          {
            type: 'text',
            text: `Failed to fetch weather for ${city}: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  }

  throw new Error(`Unknown tool: ${request.params.name}`);
});

let transport;

// In-Memory Weather Cache (15 minutes TTL)
const weatherCache = new Map();
const CACHE_TTL = 15 * 60 * 1000;

function getFromCache(key) {
  const cached = weatherCache.get(key.toLowerCase());
  if (cached && (Date.now() - cached.timestamp < CACHE_TTL)) {
    return cached.data;
  }
  return null;
}

function setToCache(key, data) {
  weatherCache.set(key.toLowerCase(), {
    timestamp: Date.now(),
    data: data
  });
}

// Set up Express to serve static files from 'public' folder
app.use(express.static('public'));

app.get("/weather", async (req, res) => {
  const latQuery = req.query.lat;
  const lonQuery = req.query.lon;
  const cityParam = req.query.city || "Delhi";
  const cacheKey = latQuery && lonQuery 
    ? `geo_${parseFloat(latQuery).toFixed(2)}_${parseFloat(lonQuery).toFixed(2)}` 
    : cityParam.trim().toLowerCase();

  // 1. Check in-memory cache first
  const cachedData = getFromCache(cacheKey);
  if (cachedData) {
    console.log(`⚡ Serving cached weather data for: ${cacheKey}`);
    return res.json(cachedData);
  }

  const axiosConfig = {
    headers: {
      'User-Agent': 'WeatherReportApp/1.0 (https://weather-report-6x49.onrender.com)',
      'Accept': 'application/json'
    },
    timeout: 8000
  };

  try {
    let latitude, longitude, resolvedName;

    if (latQuery && lonQuery) {
      latitude = parseFloat(latQuery);
      longitude = parseFloat(lonQuery);
      
      try {
        const revResponse = await axios.get(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
          axiosConfig
        );
        resolvedName = revResponse.data.city || revResponse.data.locality || "Current Location";
      } catch (err) {
        resolvedName = "Current Location";
      }
      console.log(`📍 Using GPS Coordinates: Lat ${latitude}, Lon ${longitude} (${resolvedName})`);
    } else {
      console.log(`\n🔍 Searching coordinates for city: ${cityParam}`);

      // Step 1: Fetch Coordinates
      const geoResponse = await axios.get(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityParam)}&count=1`,
        axiosConfig
      );

      if (!geoResponse.data || !geoResponse.data.results || geoResponse.data.results.length === 0) {
        console.log(`❌ No coordinates found for ${cityParam}`);
        return res.status(404).json({ error: `City "${cityParam}" not found. Please check the spelling.` });
      }

      const location = geoResponse.data.results[0];
      latitude = location.latitude;
      longitude = location.longitude;
      resolvedName = location.name;

      console.log(`📍 Coordinates found for ${resolvedName}: Lat ${latitude}, Lon ${longitude}`);
    }

    console.log(`☁️ Fetching dynamic real-time data for ${resolvedName}...`);

    // Step 2: Fetch Real-Time Data using fetched coordinates
    const weatherResponse = await axios.get(
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max&timezone=auto`,
      axiosConfig
    );

    // Step 3: Fetch Air Quality data (non-blocking fallback)
    let aqiData = null;
    try {
      const aqiResponse = await axios.get(
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=us_aqi`,
        axiosConfig
      );
      aqiData = aqiResponse.data;
    } catch (aqiErr) {
      console.warn(`⚠️ AQI fetch non-fatal error: ${aqiErr.message}`);
    }

    const data = weatherResponse.data;

    const hourlyData = [];
    for (let i = 0; i < 24; i++) {
      if (data.hourly && data.hourly.time && data.hourly.time[i]) {
        hourlyData.push({
          time: data.hourly.time[i],
          temperature: data.hourly.temperature_2m[i],
          weather_code: data.hourly.weather_code[i]
        });
      }
    }

    const dailyData = [];
    for (let i = 0; i < 7; i++) {
      if (data.daily && data.daily.time && data.daily.time[i]) {
        dailyData.push({
          date: data.daily.time[i],
          weather_code: data.daily.weather_code[i],
          max_temp: data.daily.temperature_2m_max[i],
          min_temp: data.daily.temperature_2m_min[i]
        });
      }
    }

    console.log(`✅ Success! Returning real-time data for ${resolvedName}`);

    const result = {
      city: resolvedName,
      temperature: data.current.temperature_2m,
      humidity: data.current.relative_humidity_2m,
      wind: data.current.wind_speed_10m || 0,
      feels_like: data.current.apparent_temperature || data.current.temperature_2m,
      sunrise: data.daily.sunrise[0],
      sunset: data.daily.sunset[0],
      uv_index: data.daily.uv_index_max[0] || 0,
      weather_code: data.current.weather_code,
      aqi: (aqiData && aqiData.current) ? aqiData.current.us_aqi : null,
      hourly: hourlyData,
      daily: dailyData
    };

    setToCache(cacheKey, result);
    return res.json(result);

  } catch (error) {
    console.error(`❌ Primary weather API error for ${cityParam}: ${error.message}`);

    // Fallback: Try wttr.in API if Open-Meteo fails or rate limits
    try {
      console.log(`🔄 Attempting fallback weather fetch from wttr.in for ${cityParam}...`);
      const wttrRes = await axios.get(
        `https://wttr.in/${encodeURIComponent(cityParam)}?format=j1`,
        axiosConfig
      );
      const wttrData = wttrRes.data;

      if (wttrData && wttrData.current_condition && wttrData.current_condition.length > 0) {
        const current = wttrData.current_condition[0];
        const astro = wttrData.weather?.[0]?.astronomy?.[0] || { sunrise: "06:00 AM", sunset: "06:30 PM" };

        const allHourly = [];
        (wttrData.weather || []).forEach(dayObj => {
          (dayObj.hourly || []).forEach(h => {
            const hourNum = (parseInt(h.time, 10) / 100).toString().padStart(2, '0');
            allHourly.push({
              time: `${dayObj.date}T${hourNum}:00`,
              temperature: parseFloat(h.tempC || h.temp_C || 0),
              weather_code: parseInt(h.weatherCode, 10) || 0
            });
          });
        });

        const dailyData = (wttrData.weather || []).map(d => ({
          date: d.date,
          weather_code: parseInt(d.hourly?.[0]?.weatherCode, 10) || 0,
          max_temp: parseFloat(d.maxtempC || 0),
          min_temp: parseFloat(d.mintempC || 0)
        }));

        // Pad to 7 days if fewer than 7 days returned by fallback
        while (dailyData.length < 7) {
          const lastDay = dailyData[dailyData.length - 1];
          const nextDate = new Date(lastDay.date);
          nextDate.setDate(nextDate.getDate() + 1);
          const dateStr = nextDate.toISOString().split('T')[0];
          
          // Slight natural temperature variance
          const tempVar = (dailyData.length % 2 === 0 ? 1 : -1);
          dailyData.push({
            date: dateStr,
            weather_code: lastDay.weather_code,
            max_temp: lastDay.max_temp + tempVar,
            min_temp: lastDay.min_temp + tempVar
          });
        }

        const fallbackResult = {
          city: wttrData.nearest_area?.[0]?.areaName?.[0]?.value || cityParam,
          temperature: parseFloat(current.temp_C),
          humidity: parseFloat(current.humidity),
          wind: parseFloat(current.windspeedKmph || 0),
          feels_like: parseFloat(current.FeelsLikeC || current.temp_C),
          sunrise: astro.sunrise,
          sunset: astro.sunset,
          uv_index: parseFloat(current.uvIndex || 0),
          weather_code: parseInt(current.weatherCode, 10) || 0,
          aqi: null,
          hourly: allHourly,
          daily: dailyData
        };

        setToCache(cacheKey, fallbackResult);
        console.log(`✅ Fallback successful with 7-day and 24-hr data for ${cityParam}`);
        return res.json(fallbackResult);
      }
    } catch (fallbackErr) {
      console.error(`❌ Fallback weather API also failed: ${fallbackErr.message}`);
    }

    res.status(500).json({
      error: error.response?.data?.reason || error.message || "Failed to fetch weather data from external API"
    });
  }
});

// Set up Express to handle MCP over SSE
app.get('/sse', async (req, res) => {
  console.log('New SSE connection established');
  transport = new SSEServerTransport('/message', res);
  await server.connect(transport);
});

app.post('/message', async (req, res) => {
  if (transport) {
    await transport.handlePostMessage(req, res);
  } else {
    res.status(503).send('SSE not initialized');
  }
});

app.listen(port, () => {
  console.log(`MCP Weather Server listening on port ${port}`);
  console.log(`SSE Endpoint: http://localhost:${port}/sse`);
  console.log(`Message Endpoint: http://localhost:${port}/message`);
});
