
import requests
import logging
from datetime import datetime, timedelta, timezone
from app.database import get_database

logger = logging.getLogger(__name__)

GEOCODING_API_URL = (
    "https://geocoding-api.open-meteo.com/v1/search"
)

WEATHER_API_URL = (
    "https://api.open-meteo.com/v1/forecast"
)

WEATHER_CACHE_COLLECTION = "weather_cache"
WEATHER_CACHE_MINUTES = 30
WEATHER_CACHE_MAX_STALE_HOURS = 6


class WeatherAPIError(Exception):
    pass


class WeatherRateLimited(WeatherAPIError):
    pass


class WeatherAPITimeout(Exception):
    pass


class LocationNotFound(Exception):
    pass


def _request_json(url, params):
    """Make a safe request to an Open-Meteo endpoint."""

    try:
        response = requests.get(url, params=params, timeout=15)
        response.raise_for_status()
        data = response.json()

        if not isinstance(data, dict) or data.get("error"):
            raise WeatherAPIError(
                "The weather provider returned an invalid response."
            )

        return data

    except requests.exceptions.Timeout as error:
        raise WeatherAPITimeout(
            "The weather service took too long to respond."
        ) from error

    except requests.exceptions.HTTPError as error:
        if error.response is not None and error.response.status_code == 429:
            logger.warning("Open-Meteo rate limit reached.")
            raise WeatherRateLimited(
                "The weather provider rate limit was reached."
            ) from error

        logger.exception("Open-Meteo HTTP request failed. Endpoint: %s", url)
        raise WeatherAPIError(
            "Unable to connect to the weather provider."
        ) from error

    except requests.exceptions.RequestException as error:
        logger.exception("Open-Meteo request failed. Endpoint: %s", url)
        raise WeatherAPIError(
            "Unable to connect to the weather provider."
        ) from error

    except ValueError as error:
        logger.exception("Open-Meteo returned invalid JSON. Endpoint: %s", url)
        raise WeatherAPIError(
            "The weather provider returned invalid JSON."
        ) from error
def _same_location_name(value, expected):
    """Compare location names without case sensitivity."""
    return (
        isinstance(value, str)
        and isinstance(expected, str)
        and value.strip().casefold() == expected.strip().casefold()
    )


def get_location_coordinates(
    district,
    sector,
    cell=None,
    village=None
):
    """
    Find the best available coordinates for a Rwandan parcel.

    Search order:
    village -> cell -> sector -> district.

    More specific results must match their administrative context.
    """

    if not isinstance(district, str) or not district.strip():
        raise LocationNotFound("A valid district is required.")

    if not isinstance(sector, str) or not sector.strip():
        raise LocationNotFound("A valid sector is required.")

    district = district.strip()
    sector = sector.strip()

    if cell is not None:
        if not isinstance(cell, str) or not cell.strip():
            cell = None
        else:
            cell = cell.strip()

    if village is not None:
        if not isinstance(village, str) or not village.strip():
            village = None
        else:
            village = village.strip()

    # Try the most specific locations first.
    search_levels = []

    if village:
        search_levels.append(("village", village))

    if cell:
        search_levels.append(("cell", cell))

    search_levels.append(("sector", sector))
    search_levels.append(("district", district))

    for precision, place_name in search_levels:

        location_data = _request_json(
            GEOCODING_API_URL,
            {
                "name": place_name,
                "count": 10,
                "countryCode": "RW",
                "language": "en",
                "format": "json"
            }
        )

        results = location_data.get("results", [])

        if not isinstance(results, list):
            raise WeatherAPIError(
                "Invalid geocoding response."
            )

        for result in results:

            if not isinstance(result, dict):
                continue

            if result.get("country_code", "").upper() != "RW":
                continue

            # The returned place must match the searched name.
            if not _same_location_name(
                result.get("name"),
                place_name
            ):
                continue

            administrative_areas = [
                result.get("admin1", ""),
                result.get("admin2", ""),
                result.get("admin3", ""),
                result.get("admin4", "")
            ]

            # The requested district must appear in the
            # returned administrative hierarchy.
            district_matches = any(
                _same_location_name(area, district)
                for area in administrative_areas
            )

            if precision == "district":
                context_matches = True

            elif precision == "sector":
                context_matches = district_matches

            else:
                # Village and cell results must match both
                # the requested district and sector.
                sector_matches = any(
                    _same_location_name(area, sector)
                    for area in administrative_areas
                )

                context_matches = (
                    district_matches and sector_matches
                )

            if not context_matches:
                continue

            latitude = result.get("latitude")
            longitude = result.get("longitude")

            if (
                isinstance(latitude, bool)
                or not isinstance(latitude, (int, float))
                or not -90 <= latitude <= 90
            ):
                continue

            if (
                isinstance(longitude, bool)
                or not isinstance(longitude, (int, float))
                or not -180 <= longitude <= 180
            ):
                continue

            return {
                "latitude": latitude,
                "longitude": longitude,
                "resolved_location": result.get("name"),
                "district": district,
                "sector": sector,
                "cell": cell,
                "village": village,
                "precision": precision
            }

    raise LocationNotFound(
        "The location could not be identified. "
        "Please check the district, sector, cell and village."
    )



def get_weather(latitude, longitude):
    """Retrieve weather using a shared MongoDB cache."""

    if not (-90 <= latitude <= 90):
        raise ValueError("Invalid latitude.")

    if not (-180 <= longitude <= 180):
        raise ValueError("Invalid longitude.")

    cache_key = f"{latitude:.5f}:{longitude:.5f}"
    now = datetime.now(timezone.utc)

    cache_collection = None
    cached_record = None

    # Cache failures must not prevent live weather retrieval.
    try:
        cache_collection = get_database()[WEATHER_CACHE_COLLECTION]
        cached_record = cache_collection.find_one(
            {"_id": cache_key},
            {"_id": 0}
        )
    except Exception:
        logger.exception("Unable to read weather cache.")

    cached_data = None
    cached_time = None

    if cached_record:
        cached_data = cached_record.get("data")
        cached_time = cached_record.get("fetched_at")

        if isinstance(cached_time, str):
            try:
                cached_time = datetime.fromisoformat(cached_time)
            except ValueError:
                cached_time = None

        if isinstance(cached_time, datetime):
            if cached_time.tzinfo is None:
                cached_time = cached_time.replace(tzinfo=timezone.utc)

    # Return fresh cached weather without contacting Open-Meteo.
    if (
        isinstance(cached_data, dict)
        and isinstance(cached_time, datetime)
        and now - cached_time < timedelta(minutes=WEATHER_CACHE_MINUTES)
    ):
        return {
            **cached_data,
            "_cache_metadata": {
                "status": "cached",
                "retrieved_at": cached_time.isoformat()
            }
        }

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": (
            "temperature_2m,"
            "relative_humidity_2m,"
            "apparent_temperature,"
            "precipitation,"
            "rain,"
            "weather_code,"
            "cloud_cover,"
            "wind_speed_10m,"
            "wind_direction_10m,"
            "wind_gusts_10m"
        ),
        "daily": (
            "temperature_2m_max,"
            "temperature_2m_min,"
            "precipitation_sum,"
            "precipitation_probability_max,"
            "wind_speed_10m_max,"
            "uv_index_max"
        ),
        "forecast_days": 7,
        "timezone": "Africa/Kigali",
        "temperature_unit": "celsius",
        "wind_speed_unit": "kmh",
        "precipitation_unit": "mm"
    }

    try:
        data = _request_json(WEATHER_API_URL, params)

        if not isinstance(data.get("current"), dict):
            raise WeatherAPIError(
                "Current weather information is unavailable."
            )

        # Save successful weather for reuse.
        if cache_collection is not None:
            try:
                cache_collection.replace_one(
                    {"_id": cache_key},
                    {
                        "_id": cache_key,
                        "latitude": latitude,
                        "longitude": longitude,
                        "data": data,
                        "fetched_at": now.isoformat()
                    },
                    upsert=True
                )
            except Exception:
                logger.exception("Unable to save weather cache.")

        return {
            **data,
            "_cache_metadata": {
                "status": "live",
                "retrieved_at": now.isoformat()
            }
        }

    except (WeatherRateLimited, WeatherAPIError, WeatherAPITimeout):
        # Use the last successful forecast only within six hours.
        if (
            isinstance(cached_data, dict)
            and isinstance(cached_time, datetime)
            and timedelta(0) <= now - cached_time
            <= timedelta(hours=WEATHER_CACHE_MAX_STALE_HOURS)
        ):
            logger.warning(
                "Using previously cached weather after provider failure."
            )

            return {
                **cached_data,
                "_cache_metadata": {
                    "status": "stale_fallback",
                    "retrieved_at": cached_time.isoformat()
                }
            }

        raise