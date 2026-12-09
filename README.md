# NestFind — Property Search Portal

A real estate search portal for Kerala, built with **Spring Boot**. Buyers search listings by city, price, bedrooms and distance. Agents manage their own listings and enquiries. Admins see a dashboard across all agents.

**Live demo (UI in demo mode):** https://arshad6789.github.io/property-search-portal/

![NestFind screenshot](docs/screenshot.png)

## Features

- **Dynamic search:** keyword, city, type, buy/rent, price range and bedrooms, built as a JPA `Specification` so only the filters you use go into the SQL
- **Location-based search:** "within 10 km of Alappuzha" using a bounding-box pre-filter in SQL and the haversine formula in Java, sorted by distance
- **Role-based access control** with Spring Security:

  | Role | Can do |
  |---|---|
  | Anyone | Search, view listings, send an enquiry |
  | `AGENT` | Create, edit and delete **their own** listings; read enquiries on them |
  | `ADMIN` | Manage every listing, read all enquiries, view dashboard stats |

- **Validation** with Jakarta Bean Validation; errors come back as RFC 7807 `ProblemDetail` with per-field messages
- **Paging and sorting:** newest, price, nearest
- **Responsive web UI** in vanilla JavaScript: results grid, schematic map with pins, listing forms, agent and admin views
- **Demo mode:** when the UI runs without the backend (GitHub Pages), it uses the same seed data and rules in the browser

## Tech stack

Java 17 · Spring Boot 3.3 · Spring Web · Spring Data JPA (Hibernate) · Spring Security · Bean Validation · H2 / SQL Server · JUnit 5 + MockMvc · HTML5, CSS3, JavaScript · GitHub Actions

## Run locally

```bash
git clone https://github.com/arshad6789/property-search-portal.git
cd property-search-portal
mvn spring-boot:run
# open http://localhost:8080
```

It starts with an in-memory H2 database and 24 sample listings.

**Demo accounts:** `anu.agent` / `agent123`, `vivek.agent` / `agent123`, `admin` / `admin123`

### Use SQL Server instead of H2

```bash
export DB_URL="jdbc:sqlserver://localhost:1433;databaseName=nestfind;encrypt=true;trustServerCertificate=true"
export DB_USER=sa DB_PASSWORD=yourPassword
mvn spring-boot:run -Dspring-boot.run.profiles=sqlserver
```

## API

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/properties` | Public | Search. Params: `q, city, type, listingType, minPrice, maxPrice, minBedrooms, lat, lng, radiusKm, sort, page, size` |
| GET | `/api/properties/{id}` | Public | One listing |
| POST | `/api/properties/{id}/enquiries` | Public | Send an enquiry |
| POST | `/api/properties` | Agent, Admin | Create a listing |
| PUT | `/api/properties/{id}` | Owner agent, Admin | Update a listing |
| DELETE | `/api/properties/{id}` | Owner agent, Admin | Delete a listing |
| GET | `/api/my/listings` | Agent, Admin | Own listings (admin: all) |
| GET | `/api/enquiries` | Agent, Admin | Enquiries on own listings (admin: all) |
| GET | `/api/admin/stats` | Admin | Dashboard numbers |
| GET | `/api/me` | Signed in | Current user and roles |

Example:

```bash
curl "http://localhost:8080/api/properties?lat=9.4981&lng=76.3388&radiusKm=10&listingType=SALE"
curl -u anu.agent:agent123 -H "Content-Type: application/json" \
     -d '{"title":"2BHK flat","city":"Kochi","type":"APARTMENT","listingType":"SALE","price":5200000}' \
     http://localhost:8080/api/properties
```

## Project structure

```
src/main/java/com/arshad/propertyportal
├── config/       SecurityConfig (roles, HTTP Basic), DataSeeder
├── controller/   PropertyController, AccountController, HealthController
├── domain/       Property, Enquiry, enums
├── dto/          request/response records, SearchCriteria
├── exception/    ApiExceptionHandler (ProblemDetail), NotFoundException
├── repository/   Spring Data repositories, PropertySpecifications
└── service/      PropertyService (search, ownership checks), GeoUtils (haversine)
src/main/resources/static   web UI + seed data (data/*.json)
src/test/java               MockMvc API tests, GeoUtils unit tests
```

## Tests

```bash
mvn test
```

The tests cover filtering, radius search, 401 for anonymous writes, 403 when an agent edits another agent's listing, validation errors, and enquiry visibility.

## License

MIT © Arshad Muhammed Hashim
