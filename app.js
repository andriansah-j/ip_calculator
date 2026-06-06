/**
 * IP Nexus - Core Logic and UI Controller
 * Dedicated to high-performance subnetting, parsing, and interactive visual aids.
 */

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Lucide Icons
  lucide.createIcons();

  // Global App State
  const state = {
    theme: localStorage.getItem('theme') || 'dark',
    activeTab: 'ipv4',
    ipv4: {
      address: '192.168.1.1',
      prefix: 24,
      val: 3232235777,
    },
    ipv6: {
      address: '2001:db8::1',
      prefix: 64,
      val: 42540766411282592856969064092236688589n,
    },
    subnetter: {
      version: 'v4', // v4 or v6
      baseNetwork: '192.168.1.0/24',
      strategy: 'num-subnets',
      value: 4
    }
  };

  // Set theme from state
  document.documentElement.setAttribute('data-theme', state.theme);

  // Initialize Elements
  initTabs();
  initThemeToggle();
  initCopyHandlers();
  
  // Initialize Calculators
  initIPv4Calc();
  initIPv6Calc();
  initSubnetter();
  initConverter();

  // ================= TAB NAVIGATION =================
  function initTabs() {
    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const targetTab = tab.getAttribute('data-tab');
        
        // Update tabs active state
        tabs.forEach(t => {
          t.classList.remove('active');
          t.setAttribute('aria-selected', 'false');
        });
        tab.classList.add('active');
        tab.setAttribute('aria-selected', 'true');

        // Update content active state
        const contents = document.querySelectorAll('.tab-content');
        contents.forEach(c => {
          c.classList.remove('active');
        });
        
        const targetContent = document.getElementById(`tab-${targetTab}`);
        if (targetContent) {
          targetContent.classList.add('active');
        }

        state.activeTab = targetTab;
        
        // Refresh Lucide icons inside newly visible content if needed
        lucide.createIcons();
      });
    });
  }

  // ================= THEME TOGGLE =================
  function initThemeToggle() {
    const btn = document.getElementById('theme-toggle-btn');
    if (!btn) return;
    
    btn.addEventListener('click', () => {
      const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
      state.theme = nextTheme;
      localStorage.setItem('theme', nextTheme);
      document.documentElement.setAttribute('data-theme', nextTheme);
      showToast(`Switched to ${nextTheme} mode`, 'info');
    });
  }

  // ================= TOAST NOTIFICATION SYSTEM =================
  function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'toast-error' : ''}`;
    
    const iconName = type === 'error' ? 'alert-triangle' : 'check-circle';
    toast.innerHTML = `
      <i data-lucide="${iconName}"></i>
      <span>${message}</span>
    `;
    
    container.appendChild(toast);
    lucide.createIcons({ attrs: { class: 'lucide-toast-icon' } });

    // Toast removes itself after animation completes (3s total: 2.5s delay + 0.3s fade)
    setTimeout(() => {
      toast.remove();
    }, 3000);
  }

  // ================= COPY HANDLERS =================
  function initCopyHandlers() {
    // Copy single items
    document.addEventListener('click', async (e) => {
      if (e.target.classList.contains('copyable')) {
        const textToCopy = e.target.textContent.trim();
        try {
          await navigator.clipboard.writeText(textToCopy);
          showToast(`Copied: ${textToCopy}`);
        } catch (err) {
          showToast('Failed to copy text', 'error');
        }
      }
    });

    // Copy all results from a card
    const copyAllBtns = document.querySelectorAll('.copy-all-btn');
    copyAllBtns.forEach(btn => {
      btn.addEventListener('click', async () => {
        const targetId = btn.getAttribute('data-target');
        const grid = document.getElementById(targetId);
        if (!grid) return;

        let resultString = '';
        const tiles = grid.querySelectorAll('.result-tile');
        tiles.forEach(tile => {
          const label = tile.querySelector('.tile-label').textContent.trim();
          const valueElement = tile.querySelector('.tile-value');
          const value = valueElement ? valueElement.textContent.trim() : '';
          resultString += `${label}: ${value}\n`;
        });

        try {
          await navigator.clipboard.writeText(resultString);
          showToast('Copied all results to clipboard!');
        } catch (err) {
          showToast('Failed to copy results', 'error');
        }
      });
    });
  }


  // ================= HELPER FUNCTIONS =================
  
  // IPv4 string to 32-bit unsigned int
  function ip4ToVal(ipStr) {
    const parts = ipStr.split('.').map(Number);
    if (parts.length !== 4 || parts.some(isNaN) || parts.some(p => p < 0 || p > 255)) {
      return null;
    }
    return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
  }

  // 32-bit unsigned int to IPv4 string
  function valToIp4(val) {
    return [
      (val >>> 24) & 255,
      (val >>> 16) & 255,
      (val >>> 8) & 255,
      val & 255
    ].join('.');
  }

  // Expand standard or shorthand IPv4 (e.g. "10" -> "10.0.0.0", "192.168.1" -> "192.168.1.0")
  function expandIPv4(ipStr) {
    let parts = ipStr.trim().split('.');
    if (parts.length === 1 && parts[0] === '') return '0.0.0.0';
    
    // Fill remaining octets with zero
    while (parts.length < 4) {
      parts.push('0');
    }
    
    // Clean each octet (ensure they are integers, clamped to 255)
    parts = parts.map(p => {
      const num = parseInt(p, 10);
      return isNaN(num) ? 0 : Math.min(255, Math.max(0, num));
    });
    
    return parts.join('.');
  }

  // Parse subnet mask to prefix length (e.g. "255.255.255.0" -> 24)
  // Returns -1 if mask is invalid or non-contiguous
  function maskToPrefix(maskStr) {
    maskStr = maskStr.trim();
    if (maskStr.startsWith('/')) {
      const p = parseInt(maskStr.substring(1), 10);
      return (p >= 0 && p <= 32) ? p : -1;
    }
    
    if (/^\d+$/.test(maskStr)) {
      const p = parseInt(maskStr, 10);
      return (p >= 0 && p <= 32) ? p : -1;
    }
    
    const maskVal = ip4ToVal(maskStr);
    if (maskVal === null) return -1;
    
    // Contiguous check: (~maskVal + 1) must be a power of 2
    // A power of 2 satisfies: (x & (x - 1)) === 0
    const inverted = (~maskVal) >>> 0;
    const powerTest = (inverted + 1) >>> 0;
    const isContiguous = (powerTest & (powerTest - 1)) === 0;
    
    if (!isContiguous && maskVal !== 0) {
      return -1;
    }
    
    // Count leading bits
    let prefix = 0;
    let temp = maskVal;
    while ((temp & 0x80000000) !== 0) {
      prefix++;
      temp = (temp << 1) >>> 0;
    }
    return prefix;
  }

  // Parse IPv6 address into BigInt
  // Returns null if invalid
  function ip6ToVal(ipStr) {
    ipStr = ipStr.trim();
    
    // Check basic structural validity
    if (ipStr.includes(':::') || ipStr.split('::').length > 2) return null;
    
    // Support IPv4-mapped IPv6 address (e.g., ::ffff:192.168.1.1)
    if (ipStr.includes('.')) {
      const lastCol = ipStr.lastIndexOf(':');
      if (lastCol === -1) return null;
      const ipv4Part = ipStr.substring(lastCol + 1);
      const ipv4Val = ip4ToVal(ipv4Part);
      if (ipv4Val === null) return null;
      
      const ipv6Part = ipStr.substring(0, lastCol + 1);
      const hexV4High = (ipv4Val >>> 16).toString(16).padStart(4, '0');
      const hexV4Low = (ipv4Val & 0xffff).toString(16).padStart(4, '0');
      ipStr = `${ipv6Part}${hexV4High}:${hexV4Low}`;
    }

    const parts = ipStr.split('::');
    let left = parts[0] ? parts[0].split(':') : [];
    let right = parts[1] ? parts[1].split(':') : [];

    // Filter out empty items that could result from leading/trailing ::
    if (left.length === 1 && left[0] === '') left = [];
    if (right.length === 1 && right[0] === '') right = [];

    const totalFilled = left.length + right.length;
    if (totalFilled > 8 || (parts.length === 1 && totalFilled !== 8)) return null;

    const missingGroupsCount = 8 - totalFilled;
    const middle = Array(missingGroupsCount).fill('0');

    const groups = [...left, ...middle, ...right];
    
    let bigIntVal = 0n;
    for (let i = 0; i < 8; i++) {
      const g = groups[i];
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
      bigIntVal = (bigIntVal << 16n) + BigInt(parseInt(g, 16));
    }
    
    return bigIntVal;
  }

  // Convert BigInt to compressed IPv6 string
  function valToIp6(val) {
    const hextets = [];
    let temp = val;
    for (let i = 0; i < 8; i++) {
      hextets.unshift(Number(temp & 0xffffn).toString(16));
      temp = temp >> 16n;
    }

    // Find longest contiguous sequence of zeros (RFC 5952)
    let maxZeroStart = -1;
    let maxZeroCount = 0;
    let currentZeroStart = -1;
    let currentZeroCount = 0;

    for (let i = 0; i < 8; i++) {
      if (hextets[i] === '0') {
        if (currentZeroCount === 0) currentZeroStart = i;
        currentZeroCount++;
      } else {
        if (currentZeroCount > maxZeroCount) {
          maxZeroCount = currentZeroCount;
          maxZeroStart = currentZeroStart;
        }
        currentZeroCount = 0;
      }
    }
    if (currentZeroCount > maxZeroCount) {
      maxZeroCount = currentZeroCount;
      maxZeroStart = currentZeroStart;
    }

    // Compress if we found a sequence of zeros of length 2 or more
    if (maxZeroCount >= 2) {
      const left = hextets.slice(0, maxZeroStart).join(':');
      const right = hextets.slice(maxZeroStart + maxZeroCount).join(':');
      return `${left}::${right}`;
    }

    return hextets.join(':');
  }

  // Convert BigInt to expanded (uncompressed) IPv6 string
  function valToIp6Expanded(val) {
    const hextets = [];
    let temp = val;
    for (let i = 0; i < 8; i++) {
      const hex = Number(temp & 0xffffn).toString(16).padStart(4, '0');
      hextets.unshift(hex);
      temp = temp >> 16n;
    }
    return hextets.join(':');
  }

  // Scientific notation formatting for BigInts
  function formatScientific(bigintVal) {
    const str = bigintVal.toString();
    if (str.length <= 6) return str;
    const exponent = str.length - 1;
    const decimal = str.slice(1, 4);
    return `${str[0]}.${decimal} &times; 10<sup>${exponent}</sup>`;
  }


  // ================= IPV4 CALCULATOR MODULE =================
  function initIPv4Calc() {
    const addressInput = document.getElementById('ipv4-address');
    const maskInput = document.getElementById('ipv4-mask');
    const cidrSelect = document.getElementById('ipv4-cidr-select');
    const slider = document.getElementById('ipv4-cidr-slider');
    const sliderVal = document.getElementById('ipv4-cidr-slider-value');
    
    const calcBtn = document.getElementById('ipv4-calc-btn');
    const clearBtn = document.getElementById('ipv4-clear-btn');
    
    // Populate select dropdown
    for (let i = 32; i >= 0; i--) {
      const option = document.createElement('option');
      option.value = i;
      option.textContent = `/${i} (${valToIp4(i === 0 ? 0 : (~0 << (32 - i)) >>> 0)})`;
      if (i === 24) option.selected = true;
      cidrSelect.appendChild(option);
    }

    // Sync Slider -> UI Prefix values
    slider.addEventListener('input', () => {
      const val = parseInt(slider.value, 10);
      sliderVal.textContent = `/${val}`;
      cidrSelect.value = val;
      maskInput.value = `/${val}`;
      calculateIPv4();
    });

    // Sync Select -> UI Prefix values
    cidrSelect.addEventListener('change', () => {
      const val = parseInt(cidrSelect.value, 10);
      slider.value = val;
      sliderVal.textContent = `/${val}`;
      maskInput.value = `/${val}`;
      calculateIPv4();
    });

    // Input Change on Mask text field
    maskInput.addEventListener('input', () => {
      const prefix = maskToPrefix(maskInput.value);
      if (prefix !== -1) {
        slider.value = prefix;
        sliderVal.textContent = `/${prefix}`;
        cidrSelect.value = prefix;
        calculateIPv4();
      }
    });

    // Auto-calculate on IP text input change
    addressInput.addEventListener('input', () => {
      const val = ip4ToVal(addressInput.value);
      const wrapper = addressInput.closest('.input-field-wrapper');
      const badge = document.getElementById('ipv4-address-validation');
      
      if (val !== null) {
        wrapper.classList.remove('invalid');
        wrapper.classList.add('valid');
        badge.className = 'validation-badge valid';
        badge.textContent = 'Valid IPv4 Address';
        calculateIPv4();
      } else {
        wrapper.classList.remove('valid');
        wrapper.classList.add('invalid');
        badge.className = 'validation-badge invalid';
        badge.textContent = 'Invalid address format';
      }
    });

    calcBtn.addEventListener('click', () => {
      // Clean up IP input (expand shorthand)
      const cleanIp = expandIPv4(addressInput.value);
      addressInput.value = cleanIp;
      
      const val = ip4ToVal(cleanIp);
      const wrapper = addressInput.closest('.input-field-wrapper');
      const badge = document.getElementById('ipv4-address-validation');
      
      if (val !== null) {
        wrapper.classList.remove('invalid');
        wrapper.classList.add('valid');
        badge.className = 'validation-badge valid';
        badge.textContent = 'Valid IPv4 Address';
        calculateIPv4();
      } else {
        wrapper.classList.add('invalid');
        badge.className = 'validation-badge invalid';
        badge.textContent = 'Invalid address format';
        showToast('Please enter a valid IPv4 address', 'error');
      }
    });

    clearBtn.addEventListener('click', () => {
      addressInput.value = '192.168.1.1';
      maskInput.value = '/24';
      slider.value = 24;
      sliderVal.textContent = '/24';
      cidrSelect.value = 24;
      addressInput.closest('.input-field-wrapper').className = 'input-field-wrapper';
      document.getElementById('ipv4-address-validation').style.display = 'none';
      calculateIPv4();
      showToast('Fields cleared', 'info');
    });

    // Build the grid interactive listeners
    initIPv4BinaryToggler();

    // Trigger Initial calculation
    calculateIPv4();
  }

  function calculateIPv4() {
    const ipStr = document.getElementById('ipv4-address').value;
    const cleanIp = expandIPv4(ipStr);
    const ipInt = ip4ToVal(cleanIp);
    if (ipInt === null) return;

    const prefix = parseInt(document.getElementById('ipv4-cidr-slider').value, 10);
    
    // Core subnet maths
    const maskInt = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
    const wildcardInt = (~maskInt) >>> 0;
    const networkInt = (ipInt & maskInt) >>> 0;
    const broadcastInt = (ipInt | wildcardInt) >>> 0;

    let hostMinInt, hostMaxInt, usableHosts;
    if (prefix === 32) {
      hostMinInt = ipInt;
      hostMaxInt = ipInt;
      usableHosts = 1;
    } else if (prefix === 31) {
      hostMinInt = networkInt;
      hostMaxInt = broadcastInt;
      usableHosts = 2;
    } else {
      hostMinInt = (networkInt + 1) >>> 0;
      hostMaxInt = (broadcastInt - 1) >>> 0;
      usableHosts = (broadcastInt - networkInt - 1);
    }

    // Determine IP Class
    let ipClass = 'Unknown';
    const firstOctet = (ipInt >>> 24) & 255;
    if (firstOctet >= 0 && firstOctet <= 127) ipClass = 'A';
    else if (firstOctet >= 128 && firstOctet <= 191) ipClass = 'B';
    else if (firstOctet >= 192 && firstOctet <= 223) ipClass = 'C';
    else if (firstOctet >= 224 && firstOctet <= 239) ipClass = 'D (Multicast)';
    else if (firstOctet >= 240 && firstOctet <= 255) ipClass = 'E (Experimental)';

    // Determine Address Scope
    let ipType = 'Public';
    if (firstOctet === 10) {
      ipType = 'Private (RFC 1918 Class A)';
    } else if (firstOctet === 172 && ((ipInt >>> 16) & 255) >= 16 && ((ipInt >>> 16) & 255) <= 31) {
      ipType = 'Private (RFC 1918 Class B)';
    } else if (firstOctet === 192 && ((ipInt >>> 16) & 255) === 168) {
      ipType = 'Private (RFC 1918 Class C)';
    } else if (firstOctet === 127) {
      ipType = 'Loopback (RFC 1122)';
    } else if (firstOctet === 169 && ((ipInt >>> 16) & 255) === 254) {
      ipType = 'Link-Local (RFC 3927)';
    } else if (firstOctet === 100 && ((ipInt >>> 16) & 255) >= 64 && ((ipInt >>> 16) & 255) <= 127) {
      ipType = 'Carrier-Grade NAT (RFC 6598)';
    } else if (ipInt === 4294967295) {
      ipType = 'Limited Broadcast';
    }

    // Update state
    state.ipv4.address = cleanIp;
    state.ipv4.prefix = prefix;
    state.ipv4.val = ipInt;

    // Update Output Tiles in UI
    document.getElementById('v4-out-ip').textContent = cleanIp;
    document.getElementById('v4-out-network').textContent = valToIp4(networkInt) + ` /${prefix}`;
    document.getElementById('v4-out-mask').textContent = valToIp4(maskInt);
    document.getElementById('v4-out-broadcast').textContent = valToIp4(broadcastInt);
    document.getElementById('v4-out-range').textContent = `${valToIp4(hostMinInt)} - ${valToIp4(hostMaxInt)}`;
    document.getElementById('v4-out-hosts').textContent = usableHosts.toLocaleString();
    document.getElementById('v4-out-wildcard').textContent = valToIp4(wildcardInt);
    document.getElementById('v4-out-details').textContent = `Class ${ipClass}, ${ipType}`;

    // Update Interactive Bit Buttons
    updateIPv4BinaryGrid(ipInt, prefix);
  }

  function initIPv4BinaryToggler() {
    const bitBtns = document.querySelectorAll('.octet-block .bit-btn');
    bitBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const bitIndex = parseInt(btn.getAttribute('data-bit'), 10);
        let currentIpVal = state.ipv4.val;
        
        // Toggle specific bit in the current IP value
        const bitMask = (1 << bitIndex) >>> 0;
        if ((currentIpVal & bitMask) !== 0) {
          // Bit is 1, toggle to 0
          currentIpVal = (currentIpVal & (~bitMask)) >>> 0;
        } else {
          // Bit is 0, toggle to 1
          currentIpVal = (currentIpVal | bitMask) >>> 0;
        }

        const newIpStr = valToIp4(currentIpVal);
        document.getElementById('ipv4-address').value = newIpStr;
        
        // Trigger validate styling
        const wrapper = document.getElementById('ipv4-address').closest('.input-field-wrapper');
        wrapper.classList.remove('invalid');
        wrapper.classList.add('valid');
        document.getElementById('ipv4-address-validation').className = 'validation-badge valid';
        document.getElementById('ipv4-address-validation').textContent = 'Valid IPv4 Address';

        calculateIPv4();
      });
    });
  }

  function updateIPv4BinaryGrid(ipVal, prefix) {
    // Sync bits to buttons
    const bitBtns = document.querySelectorAll('.octet-block .bit-btn');
    bitBtns.forEach(btn => {
      const bitIndex = parseInt(btn.getAttribute('data-bit'), 10);
      const isSet = (ipVal & ((1 << bitIndex) >>> 0)) !== 0;
      
      if (isSet) {
        btn.textContent = '1';
        btn.classList.add('active');
      } else {
        btn.textContent = '0';
        btn.classList.remove('active');
      }

      // Visually differentiate network vs host bits
      // In IPv4, 32-bit index 31 is the MSB (left), bit 0 is LSB (right)
      const networkBitLimit = 32 - prefix;
      if (bitIndex >= networkBitLimit) {
        // Network bit
        btn.classList.remove('subnet-masked');
        btn.style.borderColor = 'var(--color-secondary)';
      } else {
        // Host bit
        btn.classList.add('subnet-masked');
        btn.style.borderColor = 'rgba(255, 255, 255, 0.08)';
      }
    });

    // Update decimal headers for each octet in the grid
    document.getElementById('v4-bin-oct-0-dec').textContent = (ipVal >>> 24) & 255;
    document.getElementById('v4-bin-oct-1-dec').textContent = (ipVal >>> 16) & 255;
    document.getElementById('v4-bin-oct-2-dec').textContent = (ipVal >>> 8) & 255;
    document.getElementById('v4-bin-oct-3-dec').textContent = ipVal & 255;
    
    // Draw boundary indicator line in binary block
    const indicatorOverlay = document.querySelector('.binary-mask-overlay .overlay-text');
    if (indicatorOverlay) {
      indicatorOverlay.textContent = `Network bits: ${prefix} | Host bits: ${32 - prefix}`;
    }
  }


  // ================= IPV6 CALCULATOR MODULE =================
  function initIPv6Calc() {
    const addressInput = document.getElementById('ipv6-address');
    const slider = document.getElementById('ipv6-cidr-slider');
    const sliderVal = document.getElementById('ipv6-cidr-slider-value');
    
    const calcBtn = document.getElementById('ipv6-calc-btn');
    const clearBtn = document.getElementById('ipv6-clear-btn');
    const toggleGridBtn = document.getElementById('ipv6-toggle-bin-view');
    const gridContainer = document.getElementById('v6-binary-grid');

    // Build IPv6 128-bit UI elements dynamically to prevent static HTML clutter
    buildIPv6BinaryGrid();

    // Sync Slider
    slider.addEventListener('input', () => {
      const val = parseInt(slider.value, 10);
      sliderVal.textContent = `/${val}`;
      calculateIPv6();
    });

    // Text Input Validation
    addressInput.addEventListener('input', () => {
      const val = ip6ToVal(addressInput.value);
      const wrapper = addressInput.closest('.input-field-wrapper');
      const badge = document.getElementById('ipv6-address-validation');
      
      if (val !== null) {
        wrapper.classList.remove('invalid');
        wrapper.classList.add('valid');
        badge.className = 'validation-badge valid';
        badge.textContent = 'Valid IPv6 Address';
        calculateIPv6();
      } else {
        wrapper.classList.remove('valid');
        wrapper.classList.add('invalid');
        badge.className = 'validation-badge invalid';
        badge.textContent = 'Invalid address format';
      }
    });

    calcBtn.addEventListener('click', () => {
      const ipVal = ip6ToVal(addressInput.value);
      const wrapper = addressInput.closest('.input-field-wrapper');
      const badge = document.getElementById('ipv6-address-validation');

      if (ipVal !== null) {
        // Auto-replace field with compressed formatted version
        addressInput.value = valToIp6(ipVal);
        wrapper.classList.remove('invalid');
        wrapper.classList.add('valid');
        badge.className = 'validation-badge valid';
        badge.textContent = 'Valid IPv6 Address';
        calculateIPv6();
      } else {
        wrapper.classList.add('invalid');
        badge.className = 'validation-badge invalid';
        badge.textContent = 'Invalid address format';
        showToast('Please enter a valid IPv6 address', 'error');
      }
    });

    clearBtn.addEventListener('click', () => {
      addressInput.value = '2001:db8::1';
      slider.value = 64;
      sliderVal.textContent = '/64';
      addressInput.closest('.input-field-wrapper').className = 'input-field-wrapper';
      document.getElementById('ipv6-address-validation').style.display = 'none';
      calculateIPv6();
      showToast('Fields cleared', 'info');
    });

    toggleGridBtn.addEventListener('click', () => {
      gridContainer.classList.toggle('compact');
      if (gridContainer.classList.contains('compact')) {
        toggleGridBtn.textContent = 'Toggle Standard Mode';
      } else {
        toggleGridBtn.textContent = 'Toggle Compact Mode';
      }
    });

    // Trigger Initial calculation
    calculateIPv6();
  }

  function buildIPv6BinaryGrid() {
    const gridContainer = document.getElementById('v6-binary-grid');
    if (!gridContainer) return;
    
    gridContainer.innerHTML = ''; // Clear contents

    for (let h = 0; h < 8; h++) {
      const block = document.createElement('div');
      block.className = 'ipv6-hextet-block';
      block.setAttribute('data-hextet', h);
      
      const labelDiv = document.createElement('div');
      labelDiv.className = 'hextet-label';
      labelDiv.innerHTML = `
        <span>Group ${h + 1}</span>
        <span class="hex-val" id="v6-hex-group-${h}">0000</span>
      `;
      
      const bitsRow = document.createElement('div');
      bitsRow.className = 'hextet-bits-row';
      
      // Render 16 bits per group (MSB is left)
      for (let b = 15; b >= 0; b--) {
        const bitIndex = (7 - h) * 16 + b;
        const btn = document.createElement('button');
        btn.className = 'bit-btn';
        btn.setAttribute('data-bit', bitIndex);
        btn.textContent = '0';
        
        btn.addEventListener('click', () => {
          let currentIpVal = state.ipv6.val;
          const bitPos = BigInt(bitIndex);
          const bitMask = 1n << bitPos;
          
          if ((currentIpVal & bitMask) !== 0n) {
            currentIpVal &= ~bitMask;
          } else {
            currentIpVal |= bitMask;
          }

          const newIpStr = valToIp6(currentIpVal);
          document.getElementById('ipv6-address').value = newIpStr;
          
          const wrapper = document.getElementById('ipv6-address').closest('.input-field-wrapper');
          wrapper.classList.remove('invalid');
          wrapper.classList.add('valid');
          document.getElementById('ipv6-address-validation').className = 'validation-badge valid';
          document.getElementById('ipv6-address-validation').textContent = 'Valid IPv6 Address';

          calculateIPv6();
        });

        bitsRow.appendChild(btn);
      }

      block.appendChild(labelDiv);
      block.appendChild(bitsRow);
      gridContainer.appendChild(block);
    }
  }

  function calculateIPv6() {
    const ipStr = document.getElementById('ipv6-address').value;
    const ipVal = ip6ToVal(ipStr);
    if (ipVal === null) return;

    const prefix = parseInt(document.getElementById('ipv6-cidr-slider').value, 10);
    
    // Core subnet calculations using BigInt
    const maxVal = (1n << 128n) - 1n; // 128 ones
    
    let maskVal = 0n;
    if (prefix > 0) {
      const shift = 128n - BigInt(prefix);
      maskVal = (maxVal >> shift) << shift;
    }
    
    const networkVal = ipVal & maskVal;
    
    // Last address calculation
    const invertedMask = maxVal ^ maskVal;
    const lastVal = networkVal | invertedMask;

    let hostMinVal = networkVal;
    if (prefix < 128) {
      hostMinVal = networkVal + 1n;
    }
    const hostMaxVal = lastVal;

    // Total IP addresses in subnet
    const totalIPs = 1n << (128n - BigInt(prefix));

    // Determine Address Type & Scope
    let addressType = 'Global Unicast';
    const firstWord = Number(ipVal >> 112n); // upper 16 bits
    
    if (ipVal === 0n) {
      addressType = 'Unspecified Address (::)';
    } else if (ipVal === 1n) {
      addressType = 'Loopback Address (::1)';
    } else if (firstWord >= 0xfe80 && firstWord <= 0xfebf) {
      addressType = 'Link-Local Unicast (fe80::/10)';
    } else if ((firstWord & 0xfe00) === 0xfc00) {
      // fc00::/7
      addressType = 'Unique Local (ULA, fc00::/7)';
    } else if (firstWord === 0x2001 && Number((ipVal >> 96n) & 0xffffn) === 0x0db8) {
      // 2001:db8::/32
      addressType = 'Documentation Range (2001:db8::/32)';
    } else if (firstWord === 0x2002) {
      addressType = '6to4 Transition Mechanism (2002::/16)';
    } else if ((firstWord & 0xff00) === 0xff00) {
      addressType = 'Multicast Address (ff00::/8)';
    }

    // Save state
    state.ipv6.address = valToIp6(ipVal);
    state.ipv6.prefix = prefix;
    state.ipv6.val = ipVal;

    // Update Output tiles in UI
    document.getElementById('v6-out-ip').textContent = valToIp6(ipVal);
    document.getElementById('v6-out-expanded').textContent = valToIp6Expanded(ipVal);
    document.getElementById('v6-out-network').textContent = valToIp6(networkVal) + ` /${prefix}`;
    document.getElementById('v6-out-host-min').textContent = valToIp6(hostMinVal);
    document.getElementById('v6-out-host-max').textContent = valToIp6(hostMaxVal);
    document.getElementById('v6-out-hosts').textContent = totalIPs.toLocaleString();
    document.getElementById('v6-out-hosts-scientific').innerHTML = formatScientific(totalIPs);
    document.getElementById('v6-out-details').textContent = addressType;

    // Update Interactive Bit Buttons
    updateIPv6BinaryGrid(ipVal, prefix);
  }

  function updateIPv6BinaryGrid(ipVal, prefix) {
    // Update hextet hex value labels
    let temp = ipVal;
    const hexParts = [];
    for (let i = 0; i < 8; i++) {
      hexParts.unshift(Number(temp & 0xffffn).toString(16).padStart(4, '0'));
      temp = temp >> 16n;
    }
    
    for (let i = 0; i < 8; i++) {
      const el = document.getElementById(`v6-hex-group-${i}`);
      if (el) el.textContent = hexParts[i].toUpperCase();
    }

    // Update bit buttons active states & subnet masking styling
    const bitBtns = document.querySelectorAll('.ipv6-hextet-block .bit-btn');
    bitBtns.forEach(btn => {
      const bitIndex = parseInt(btn.getAttribute('data-bit'), 10);
      const bitPos = BigInt(bitIndex);
      const isSet = (ipVal & (1n << bitPos)) !== 0n;
      
      if (isSet) {
        btn.textContent = '1';
        btn.classList.add('active');
      } else {
        btn.textContent = '0';
        btn.classList.remove('active');
      }

      // Differentiate network vs host bits
      // In IPv6, bit index 127 is MSB (left), bit 0 is LSB (right)
      const networkBitLimit = 128 - prefix;
      if (bitIndex >= networkBitLimit) {
        // Network bit
        btn.classList.remove('subnet-masked');
        btn.style.borderColor = 'var(--color-secondary)';
      } else {
        // Host bit
        btn.classList.add('subnet-masked');
        btn.style.borderColor = 'rgba(255, 255, 255, 0.08)';
      }
    });
  }


  // ================= SUBNET GENERATOR MODULE =================
  function initSubnetter() {
    const v4Tab = document.getElementById('sub-ip-v4-tab');
    const v6Tab = document.getElementById('sub-ip-v6-tab');
    const baseInput = document.getElementById('sub-base-network');
    const divideMethod = document.getElementById('sub-divide-method');
    const divideValLabel = document.getElementById('sub-divide-value-label');
    const divideInput = document.getElementById('sub-divide-value');
    const divideHelper = document.getElementById('sub-divide-helper');
    
    const generateBtn = document.getElementById('subnet-generate-btn');
    const exportBtn = document.getElementById('subnet-export-csv');
    const copyTableBtn = document.getElementById('subnet-copy-table');

    // Tab clicks for subnet generator
    v4Tab.addEventListener('click', () => {
      v4Tab.classList.add('active');
      v6Tab.classList.remove('active');
      state.subnetter.version = 'v4';
      baseInput.value = '192.168.1.0/24';
      
      // Re-enable hosts options
      divideMethod.querySelector('option[value="hosts-per-subnet"]').disabled = false;
      
      updateSubnetterInputs();
    });

    v6Tab.addEventListener('click', () => {
      v6Tab.classList.add('active');
      v4Tab.classList.remove('active');
      state.subnetter.version = 'v6';
      baseInput.value = '2001:db8:abcd::/48';
      
      // Disable hosts options (IPv6 addresses are too massive for hosts subnetting)
      divideMethod.value = 'num-subnets';
      divideMethod.querySelector('option[value="hosts-per-subnet"]').disabled = true;
      
      updateSubnetterInputs();
    });

    divideMethod.addEventListener('change', updateSubnetterInputs);
    divideInput.addEventListener('input', updateSubnetterInputs);

    function updateSubnetterInputs() {
      const method = divideMethod.value;
      const val = parseInt(divideInput.value, 10) || 1;
      
      if (method === 'num-subnets') {
        divideValLabel.textContent = 'Target Number of Subnets';
        divideInput.max = 1024;
        
        // Find next power of 2 for actual subnets generated
        const actualSubnets = Math.pow(2, Math.ceil(Math.log2(val)));
        divideHelper.textContent = `Will partition into ${actualSubnets} subnets (nearest power of 2)`;
      } else {
        divideValLabel.textContent = 'Required Hosts per Subnet';
        divideInput.max = 16777214; // A reasonable max size
        
        // Calculate prefix size based on hosts
        const requiredIPs = val + 2; // +2 for network and broadcast
        const hostBits = Math.ceil(Math.log2(requiredIPs));
        const actualHosts = Math.pow(2, hostBits) - 2;
        const prefix = 32 - hostBits;
        
        divideHelper.textContent = `Generates subnets with prefix /${prefix} supporting up to ${actualHosts} hosts`;
      }
    }

    generateBtn.addEventListener('click', generateSubnets);

    // Export generated subnets to CSV
    exportBtn.addEventListener('click', () => {
      const table = document.getElementById('subnet-result-table');
      const rows = table.querySelectorAll('tr');
      if (rows.length <= 2 && rows[1].querySelector('.table-placeholder')) {
        showToast('No subnets generated yet to export', 'error');
        return;
      }
      
      let csvContent = '';
      rows.forEach(row => {
        const cols = row.querySelectorAll('th, td');
        const rowData = [];
        cols.forEach(col => {
          // Remove button content from table headers/cells
          let text = col.textContent.replace('Copy', '').trim();
          // Escape quotes
          text = text.replace(/"/g, '""');
          rowData.push(`"${text}"`);
        });
        csvContent += rowData.join(',') + '\r\n';
      });

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `subnets_${state.subnetter.version}_export.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Downloaded CSV export!');
    });

    // Copy table data to clipboard
    copyTableBtn.addEventListener('click', async () => {
      const tableBody = document.getElementById('subnet-table-body');
      const placeholder = tableBody.querySelector('.table-placeholder');
      if (placeholder) {
        showToast('No subnets generated yet to copy', 'error');
        return;
      }

      let text = '';
      const rows = tableBody.querySelectorAll('tr');
      rows.forEach((row, i) => {
        const cols = row.querySelectorAll('td');
        const subNum = cols[0].textContent;
        const netRange = cols[1].textContent;
        const mask = cols[2].textContent;
        const hostRange = cols[3].textContent;
        const bcast = cols[4].textContent;
        const hosts = cols[5].textContent;
        text += `Subnet #${subNum}: Network=${netRange}, SubnetMask/CIDR=${mask}, UsableRange=${hostRange}, Broadcast/Anycast=${bcast}, Hosts=${hosts}\n`;
      });

      try {
        await navigator.clipboard.writeText(text);
        showToast('Subnets list copied to clipboard!');
      } catch (err) {
        showToast('Failed to copy subnets data', 'error');
      }
    });

    // Subnetting generators
    function generateSubnets() {
      const baseNetStr = baseInput.value.trim();
      const parts = baseNetStr.split('/');
      const ipAddr = parts[0];
      const prefixStr = parts[1];
      
      const tbody = document.getElementById('subnet-table-body');
      tbody.innerHTML = ''; // Clear prior results

      if (state.subnetter.version === 'v4') {
        // --- IPv4 Subnetting ---
        const ipInt = ip4ToVal(expandIPv4(ipAddr));
        const basePrefix = parseInt(prefixStr, 10);
        
        if (ipInt === null || isNaN(basePrefix) || basePrefix < 0 || basePrefix > 32) {
          tbody.innerHTML = `<tr><td colspan="6" class="table-placeholder text-danger">Invalid base Network CIDR. Format must be e.g. 192.168.1.0/24</td></tr>`;
          showToast('Invalid Base Network CIDR', 'error');
          return;
        }

        const divideVal = parseInt(divideInput.value, 10) || 1;
        let newPrefix = basePrefix;
        let subnetCount = 1;

        if (divideMethod.value === 'num-subnets') {
          const extraBits = Math.ceil(Math.log2(divideVal));
          newPrefix = basePrefix + extraBits;
          subnetCount = Math.pow(2, extraBits);
        } else {
          // Hosts per subnet
          const requiredIPs = divideVal + 2;
          const hostBits = Math.ceil(Math.log2(requiredIPs));
          newPrefix = 32 - hostBits;
          
          if (newPrefix < basePrefix) {
            tbody.innerHTML = `<tr><td colspan="6" class="table-placeholder text-danger">Required hosts per subnet exceeds base network size. Max prefix size allowed is /${basePrefix}</td></tr>`;
            showToast('Subnet partition sizing error', 'error');
            return;
          }
          subnetCount = Math.pow(2, newPrefix - basePrefix);
        }

        if (newPrefix > 32) {
          tbody.innerHTML = `<tr><td colspan="6" class="table-placeholder text-danger">Calculated Subnet prefix size /${newPrefix} exceeds IPv4 limits (/32). Select fewer subnets.</td></tr>`;
          showToast('Calculated prefix too large', 'error');
          return;
        }

        // Limit loop count to prevent browser hangs
        const displayLimit = Math.min(subnetCount, 256);
        const subnetSize = Math.pow(2, 32 - newPrefix);
        
        const maskVal = newPrefix === 0 ? 0 : (~0 << (32 - newPrefix)) >>> 0;
        const wildcardVal = (~maskVal) >>> 0;

        for (let i = 0; i < displayLimit; i++) {
          const subNetInt = (ipInt + i * subnetSize) >>> 0;
          const subBcastInt = (subNetInt | wildcardVal) >>> 0;
          
          let subMinInt, subMaxInt, usableHosts;
          if (newPrefix === 32) {
            subMinInt = subNetInt;
            subMaxInt = subNetInt;
            usableHosts = 1;
          } else if (newPrefix === 31) {
            subMinInt = subNetInt;
            subMaxInt = subBcastInt;
            usableHosts = 2;
          } else {
            subMinInt = (subNetInt + 1) >>> 0;
            subMaxInt = (subBcastInt - 1) >>> 0;
            usableHosts = subBcastInt - subNetInt - 1;
          }

          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td class="font-bold">${i + 1}</td>
            <td class="mono font-bold">${valToIp4(subNetInt)}</td>
            <td class="mono">${valToIp4(maskVal)} <span class="badge">/${newPrefix}</span></td>
            <td class="mono">${valToIp4(subMinInt)} - ${valToIp4(subMaxInt)}</td>
            <td class="mono">${valToIp4(subBcastInt)}</td>
            <td class="mono font-bold">${usableHosts.toLocaleString()}</td>
          `;
          
          tbody.appendChild(tr);
        }

        if (subnetCount > displayLimit) {
          const warningTr = document.createElement('tr');
          warningTr.innerHTML = `<td colspan="6" class="table-placeholder" style="color: var(--color-warning);">Note: Showing first ${displayLimit} subnets of ${subnetCount} total generated subnets. Export CSV for full list.</td>`;
          tbody.appendChild(warningTr);
        }
        
        showToast(`Generated ${subnetCount} IPv4 Subnets!`);

      } else {
        // --- IPv6 Subnetting ---
        const ipVal = ip6ToVal(ipAddr);
        const basePrefix = parseInt(prefixStr, 10);

        if (ipVal === null || isNaN(basePrefix) || basePrefix < 0 || basePrefix > 128) {
          tbody.innerHTML = `<tr><td colspan="6" class="table-placeholder text-danger">Invalid base IPv6 Network CIDR. Format must be e.g. 2001:db8::/48</td></tr>`;
          showToast('Invalid Base IPv6 Network CIDR', 'error');
          return;
        }

        const divideVal = parseInt(divideInput.value, 10) || 1;
        const extraBits = Math.ceil(Math.log2(divideVal));
        const newPrefix = basePrefix + extraBits;
        const subnetCount = 1n << BigInt(extraBits);

        if (newPrefix > 128) {
          tbody.innerHTML = `<tr><td colspan="6" class="table-placeholder text-danger">Calculated IPv6 Subnet prefix size /${newPrefix} exceeds limits (/128).</td></tr>`;
          showToast('Calculated prefix too large', 'error');
          return;
        }

        // Limit UI loop count (IPv6 could theoretically trigger infinite browser crash loops)
        const displayLimit = Number(subnetCount > 256n ? 256n : subnetCount);
        const shiftSize = 128n - BigInt(newPrefix);
        const subSize = 1n << shiftSize;

        for (let i = 0n; i < BigInt(displayLimit); i++) {
          const subNetVal = ipVal + i * subSize;
          const maxHextets = (1n << 128n) - 1n;
          const invertedMask = maxHextets ^ ((maxHextets >> shiftSize) << shiftSize);
          const subLastVal = subNetVal | invertedMask;
          
          let subMinVal = subNetVal;
          if (newPrefix < 128) {
            subMinVal = subNetVal + 1n;
          }

          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td class="font-bold">${Number(i + 1n)}</td>
            <td class="mono font-bold">${valToIp6(subNetVal)}</td>
            <td class="mono"><span class="badge">/${newPrefix}</span></td>
            <td class="mono">${valToIp6(subMinVal)} - ${valToIp6(subLastVal)}</td>
            <td class="mono">${valToIp6(subLastVal)}</td>
            <td class="mono font-bold">${subSize.toLocaleString()}</td>
          `;
          tbody.appendChild(tr);
        }

        if (subnetCount > BigInt(displayLimit)) {
          const warningTr = document.createElement('tr');
          warningTr.innerHTML = `<td colspan="6" class="table-placeholder" style="color: var(--color-warning);">Note: Showing first ${displayLimit} subnets of ${subnetCount} total generated subnets. Export CSV for full list.</td>`;
          tbody.appendChild(warningTr);
        }

        showToast(`Generated ${subnetCount} IPv6 Subnets!`);
      }
    }
  }


  // ================= IP CONVERTER PLAYGROUND =================
  function initConverter() {
    const convStandard = document.getElementById('conv-standard');
    const convInteger = document.getElementById('conv-integer');
    const convHex = document.getElementById('conv-hex');
    const convBinary = document.getElementById('conv-binary');

    // Add listeners with guards to prevent infinite recursive loop updates
    let activeInputId = null;

    convStandard.addEventListener('input', () => {
      activeInputId = 'standard';
      convertFromStandard();
    });

    convInteger.addEventListener('input', () => {
      activeInputId = 'integer';
      convertFromInteger();
    });

    convHex.addEventListener('input', () => {
      activeInputId = 'hex';
      convertFromHex();
    });

    convBinary.addEventListener('input', () => {
      activeInputId = 'binary';
      convertFromBinary();
    });

    function convertFromStandard() {
      const val = convStandard.value.trim();
      
      // Attempt IPv4 parsing
      let v4Val = ip4ToVal(expandIPv4(val));
      if (val.includes('.') && v4Val !== null) {
        syncOutputs(BigInt(v4Val), 32);
        return;
      }

      // Attempt IPv6 parsing
      let v6Val = ip6ToVal(val);
      if (v6Val !== null) {
        syncOutputs(v6Val, 128);
        return;
      }
      
      // Set field indicators warning if completely blank or invalid
      setFieldsError(true);
    }

    function convertFromInteger() {
      const val = convInteger.value.trim();
      if (!/^\d+$/.test(val)) {
        setFieldsError(true);
        return;
      }

      try {
        const bigIntVal = BigInt(val);
        // Deduce version based on size: 32 bits max is 4294967295
        if (bigIntVal <= 4294967295n) {
          syncOutputs(bigIntVal, 32);
        } else if (bigIntVal < (1n << 128n)) {
          syncOutputs(bigIntVal, 128);
        } else {
          setFieldsError(true);
        }
      } catch (e) {
        setFieldsError(true);
      }
    }

    function convertFromHex() {
      let val = convHex.value.trim().replace(/^0x/i, '');
      if (!/^[0-9a-fA-F]+$/.test(val)) {
        setFieldsError(true);
        return;
      }

      try {
        const bigIntVal = BigInt(`0x${val}`);
        if (val.length <= 8 && bigIntVal <= 4294967295n) {
          syncOutputs(bigIntVal, 32);
        } else if (bigIntVal < (1n << 128n)) {
          syncOutputs(bigIntVal, 128);
        } else {
          setFieldsError(true);
        }
      } catch (e) {
        setFieldsError(true);
      }
    }

    function convertFromBinary() {
      const val = convBinary.value.replace(/[^01]/g, ''); // strip everything except 0 and 1
      if (val.length === 0) {
        setFieldsError(true);
        return;
      }

      try {
        const bigIntVal = BigInt(`0b${val}`);
        if (val.length <= 32) {
          syncOutputs(bigIntVal, 32);
        } else if (val.length <= 128) {
          syncOutputs(bigIntVal, 128);
        } else {
          setFieldsError(true);
        }
      } catch (e) {
        setFieldsError(true);
      }
    }

    function syncOutputs(bigIntVal, size) {
      setFieldsError(false);

      if (size === 32) {
        const ipStr = valToIp4(Number(bigIntVal));
        const hexStr = Number(bigIntVal).toString(16).padStart(8, '0');
        const binStr = Number(bigIntVal).toString(2).padStart(32, '0');
        
        // Group binary by octets for premium display readability
        const formattedBin = binStr.match(/.{1,8}/g).join(' ');

        if (activeInputId !== 'standard') convStandard.value = ipStr;
        if (activeInputId !== 'integer') convInteger.value = bigIntVal.toString();
        if (activeInputId !== 'hex') convHex.value = hexStr;
        if (activeInputId !== 'binary') convBinary.value = formattedBin;
      } else {
        // size === 128
        const ipStr = valToIp6(bigIntVal);
        const hexStr = valToIp6Expanded(bigIntVal).replace(/:/g, '');
        const binStr = bigIntVal.toString(2).padStart(128, '0');
        
        // Group binary by 16-bit blocks (hextets) for premium readability
        const formattedBin = binStr.match(/.{1,16}/g).join('\n');

        if (activeInputId !== 'standard') convStandard.value = ipStr;
        if (activeInputId !== 'integer') convInteger.value = bigIntVal.toString();
        if (activeInputId !== 'hex') convHex.value = hexStr;
        if (activeInputId !== 'binary') convBinary.value = formattedBin;
      }
    }

    function setFieldsError(isError) {
      const inputs = [convStandard, convInteger, convHex, convBinary];
      inputs.forEach(input => {
        const wrapper = input.closest('.input-field-wrapper');
        if (isError) {
          wrapper.style.borderColor = 'rgba(239, 68, 68, 0.4)';
        } else {
          wrapper.style.borderColor = '';
        }
      });
    }
  }
});
