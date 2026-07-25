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

// Set up Express to serve static files from 'public' folder
app.use(express.static('public'));

app.get("/weather", async (req, res) => {

  try {
    const latQuery = req.query.lat;
    const lonQuery = req.query.lon;
    
    let latitude, longitude, resolvedName;

    const axiosConfig = {
      headers: {
        'User-Agent': 'WeatherReportApp/1.0 (https://weather-report-6x49.onrender.com)',
        'Accept': 'application/json'
      },
      timeout: 8000
    };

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
      const city = req.query.city || "Delhi";
      console.log(`\n🔍 Searching coordinates for city: ${city}`);

      // Step 1: Fetch Coordinates
      const geoResponse = await axios.get(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`,
        axiosConfig
      );

      if (!geoResponse.data || !geoResponse.data.results || geoResponse.data.results.length === 0) {
        console.log(`❌ No coordinates found for ${city}`);
        return res.status(404).json({ error: `City "${city}" not found. Please check the spelling.` });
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

    res.json({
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
    });
  } catch (error) {
    console.error(`❌ Backend error fetching weather: ${error.message}`);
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
