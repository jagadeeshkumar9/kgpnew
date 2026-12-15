import React from 'react';
import {
  Lightbulb,
  Gauge,
  Waves,
  Cog,
  TrafficCone,
  ParkingSquare,
  Droplet,
  Wind,
  Trash2,
  Sun,
  Sprout,
  CloudSun,
  Flame,
  Sliders,
  Zap,
  Factory,
  Leaf,
  Navigation,
  Building2,
  Camera,
  Truck,
  Home,
  Siren,
  Droplets,
  Wrench,
  Cpu,
  BatteryCharging,
} from 'lucide-react';

interface DeviceIconProps {
  icon: string;
  className?: string;
}

export const DeviceIcon: React.FC<DeviceIconProps> = ({ icon, className = 'w-4 h-4' }) => {
  switch (icon) {
    case 'bulb':
      return <Lightbulb className={className} />;
    case 'meter':
      return <Gauge className={className} />;
    case 'tank':
      return <Waves className={className} />;
    case 'cog':
      return <Cog className={className} />;
    case 'traffic':
      return <TrafficCone className={className} />;
    case 'parking':
      return <ParkingSquare className={className} />;
    case 'droplet':
      return <Droplet className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'trash':
      return <Trash2 className={className} />;
    case 'sun':
      return <Sun className={className} />;
    case 'sprout':
      return <Sprout className={className} />;
    case 'cloud-sun':
      return <CloudSun className={className} />;
    case 'gas':
    case 'flame':
      return <Flame className={className} />;
    case 'valve':
      return <Sliders className={className} />;
    case 'ev':
      return <Zap className={className} />;
    case 'factory':
      return <Factory className={className} />;
    case 'leaf':
      return <Leaf className={className} />;
    case 'navigation':
      return <Navigation className={className} />;
    case 'building':
      return <Building2 className={className} />;
    case 'camera':
      return <Camera className={className} />;
    case 'truck':
      return <Truck className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'siren':
      return <Siren className={className} />;
    case 'droplets':
      return <Droplets className={className} />;
    case 'toolbox':
    case 'faucet':
      return <Wrench className={className} />;
    case 'generator':
      return <BatteryCharging className={className} />;
    default:
      return <Cpu className={className} />;
  }
};
