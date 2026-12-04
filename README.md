# SmartRunway

**SmartRunway** is an intelligent single-runway airport scheduling and aircraft urgency monitoring simulation web application built as a hackathon MVP. It monitors preloaded landing and takeoff traffic, evaluates airborne fuel endurance, ranks aircraft with transparent rule-based logic, estimates sequence waiting times, and compares **First Come, First Served (FCFS)** against **SmartRunway Priority Scheduling**.

---

## Technology Stack

- **HTML5** (semantic, accessible markup)
- **CSS3** (custom properties design system, responsive desktop/tablet layout, keyframe animations with `prefers-reduced-motion` support)
- **Vanilla JavaScript** (modular IIFE architecture under `window.SmartRunway`)
- **`localStorage`** (demo session persistence and shared runway/aircraft state)
- **Vercel** (zero-build static deployment)

No frameworks, build tools, or backend servers are required.

---

## Demo Credentials

| Authority Role | Username | Password |
| --- | --- | --- |
| Air Traffic Controller | `atc` | `atc123` |
| Airport Operations Manager | `manager` | `manager123` |
| Emergency Operations Officer | `emergency` | `emergency123` |

All three roles share the same underlying aircraft and runway state in `localStorage` and have role-restricted dashboard access.

---

## Key Features

- **Role-Based Operations Console**:
  - **Air Traffic Controller**: Total, landing, takeoff, and critical counts, runway availability, recommended next operation, complete priority queue with current/estimated/projected total waiting times, compact active alerts, and recent activity.
  - **Airport Operations Manager**: Aggregate waiting-time metrics, simulated runway utilization, aircraft size occupancy mix, projected sequence wait chart across all slots, and FCFS vs. SmartRunway comparison.
  - **Emergency Operations Officer**: Critical and warning aircraft tables, endurance margin monitoring (`Remaining Endurance - Estimated Additional Wait - Configured Reserve`), endurance vs. wait visualization, and alert history.
- **Runway Queue & Alerts Management**: Search, filter, and sort the complete aircraft queue; filter and acknowledge alerts in the Alerts & Advisories console.
- **Predefined Demo Scenarios**: Switch between *Standard Traffic* (12 flights), *Peak Arrival Bank* (11 flights), and *Low-Fuel Priority Watch* (10 flights) with no manual add/delete aircraft forms.
- **Rule-Based Scheduling Engine**: Prioritizes airborne landing fuel endurance, applies deterministic tie-breaking and wait-time fairness, and enforces configurable runway occupancy and separation buffers.
- **What-If Simulator & Comparison**: Interactive simulated clock with Start, Pause, Resume, Reset, Speed (`1x`, `2x`, `5x`), Runway Occupied/Available toggle, threshold-crossing alerts, and live FCFS vs. SmartRunway comparison.

---

## Local Setup

1. Clone or download this repository.
2. Serve the root directory with any static HTTP server:

   ```bash
   # Using Python
   python -m http.server 8080

   # Or using Node.js
   npx serve .
   ```

3. Open `http://localhost:8080` in a modern desktop or tablet browser.

---

## Vercel Deployment

1. Push this repository to GitHub (or import the folder directly with the Vercel CLI).
2. In Vercel, create a new project pointing to the repository root:
   - **Framework Preset**: `Other`
   - **Build Command**: *(leave empty)*
   - **Output Directory**: `.` (root)
3. Deploy. `vercel.json` is included for clean static routing.

---

## Important Simulation Limitations

- **Hackathon Demonstration Only**: SmartRunway is an illustrative frontend simulation, **not** a certified air traffic control or aviation safety system.
- **No Real-World Clearances**: Calculated ranks, waiting times, and recommendations are simulated advisories based on fictional datasets and configurable assumptions; they must never be used for real-world flight operations.
- **Client-Side Demo Auth**: Credentials and `localStorage` sessions are for role demonstration only and do not provide production security.
